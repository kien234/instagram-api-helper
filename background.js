// Background Service Worker
let currentTask = {
    active: false,
    type: null, // 'fetch' or 'unfollow'
    progress: 0,
    total: 0,
    status: 'Sẵn sàng',
    results: null,
    error: null
};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getTaskStatus') {
        sendResponse(currentTask);
        return false;
    }

    if (request.action === 'fetchData') {
        currentTask.active = true;
        currentTask.type = 'fetch';
        currentTask.status = 'Đang phân tích tài khoản...';
        
        const promise = request.type === 'mutuals' 
            ? fetchMutuals(request.userId, request.count, request.fetchAll)
            : executeFetch(request.userId, request.count, request.fetchAll, request.type)
                .then(users => ({ total: users.length, users }));

        promise
            .then(data => {
                currentTask.results = data;
                currentTask.active = false;
                currentTask.status = 'Phân tích hoàn tất';
                sendResponse({ success: true, data });
            })
            .catch(error => {
                currentTask.active = false;
                currentTask.error = error.message;
                currentTask.status = 'Lỗi';
                sendResponse({ success: false, error: error.message });
            });
        return true; // Keep channel open for async response
    }

    if (request.action === 'getUserId') {
        getInstagramUserId()
            .then(userId => sendResponse({ userId }))
            .catch(() => sendResponse({ userId: null }));
        return true;
    }

    if (request.action === 'startUnfollow') {
        runUnfollowTask(request.users, request.delay);
        sendResponse({ success: true });
        return false;
    }

    if (request.action === 'stopTask') {
        currentTask.active = false;
        currentTask.status = 'Đã dừng';
        sendResponse({ success: true });
        return false;
    }
});

async function runUnfollowTask(users, delayInSeconds) {
    currentTask.active = true;
    currentTask.type = 'unfollow';
    currentTask.total = users.length;
    currentTask.progress = 0;
    
    for (const user of users) {
        if (!currentTask.active) break;
        
        const targetId = user.pk || user.id;
        currentTask.status = `Đang hủy theo dõi ${user.username}... (${currentTask.progress + 1}/${users.length})`;
        
        try {
            await unfollowUser(targetId);
            currentTask.progress++;
        } catch (e) {
            console.error(`Không thể hủy theo dõi ${user.username}:`, e);
        }

        if (currentTask.progress < users.length) {
            const jitter = (Math.random() * 2) - 1;
            const finalDelay = Math.max(1, delayInSeconds + jitter);
            await new Promise(r => setTimeout(r, finalDelay * 1000));
        }
    }
    
    currentTask.active = false;
    currentTask.status = `Đã xong! Đã hủy theo dõi ${currentTask.progress} người.`;
}

async function fetchUserInfo(userId) {
    const cookies = await chrome.cookies.getAll({ url: 'https://www.instagram.com' });
    const csrfCookie = cookies.find(c => c.name === 'csrftoken');
    if (!csrfCookie) return null;

    const headers = {
        'Accept': '*/*',
        'X-Requested-With': 'XMLHttpRequest',
        'X-Csrftoken': csrfCookie.value,
        'X-Ig-App-Id': '936619743392459',
    };

    try {
        const response = await fetch(`https://www.instagram.com/api/v1/users/${userId}/info/`, { method: 'GET', headers });
        if (response.ok) {
            const data = await response.json();
            return data.user || null;
        }
    } catch (e) {
        console.error('Lỗi khi lấy thông tin người dùng:', e);
    }
    return null;
}

async function getInstagramUserId() {
    const cookies = await chrome.cookies.getAll({ url: 'https://www.instagram.com' });
    const userIdCookie = cookies.find(c => c.name === 'ds_user_id');
    return userIdCookie ? userIdCookie.value : null;
}

async function executeFetch(userId, count, fetchAll = false, type = 'following') {
    const cookies = await chrome.cookies.getAll({ url: 'https://www.instagram.com' });
    const csrfCookie = cookies.find(c => c.name === 'csrftoken');
    
    if (!csrfCookie) {
        throw new Error('Không tìm thấy Token CSRF. Vui lòng đăng nhập Instagram.');
    }

    const headers = {
        'Accept': '*/*',
        'Accept-Language': 'vi,fr-FR;q=0.9,fr;q=0.8,en-US;q=0.7,en;q=0.6',
        'X-Requested-With': 'XMLHttpRequest',
        'X-Csrftoken': csrfCookie.value,
        'X-Ig-App-Id': '936619743392459',
        'X-Asbd-Id': '129477',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-origin'
    };

    let allUsers = [];
    let maxId = '';
    let hasNextPage = true;
    let pagesFetched = 0;

    const endpoint = type === 'followers' ? 'followers' : 'following';

    while (hasNextPage) {
        const url = `https://www.instagram.com/api/v1/friendships/${userId}/${endpoint}/?count=${count}${maxId ? `&max_id=${maxId}` : ''}${type === 'followers' ? '&search_surface=follow_list_page' : ''}`;
        
        const response = await fetch(url, { method: 'GET', headers });
        const contentType = response.headers.get('content-type');

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Lỗi API Instagram: ${response.status}. Vui lòng kiểm tra xem bạn còn đăng nhập không.`);
        }

        if (!contentType || !contentType.includes('application/json')) {
            throw new Error('Instagram trả về trang HTML thay vì dữ liệu. Điều này thường do bạn cần giải mã Captcha hoặc đăng nhập lại trên trang web Instagram.');
        }

        const data = await response.json();
        
        // Handle "checkpoint_required" or "login_required" inside JSON
        if (data.status === 'fail') {
            throw new Error(`Lỗi API Instagram: ${data.message || 'Lỗi không xác định'}`);
        }

        const users = (data.users || []).map(u => {
            // Robustly capture profile pic url
            let pic = u.profile_pic_url || u.profile_pic_url_hd || (u.hd_profile_pic_versions && u.hd_profile_pic_versions[0] ? u.hd_profile_pic_versions[0].url : null);
            
            // Filter out Instagram's default anonymous profile pictures as they often fail to load in extensions
            if (pic && pic.includes('anonymous_profile_pic')) {
                pic = null;
            }

            return {
                id: (u.pk || u.id).toString(),
                username: u.username,
                full_name: u.full_name,
                profile_pic_url: pic,
                is_verified: u.is_verified,
                is_private: u.is_private
            };
        });
        
        allUsers = allUsers.concat(users);
        
        // Update progress in background
        currentTask.progress = allUsers.length;
        // If we don't know the total, we can't show a perfect percentage, 
        // but we can set a temporary total or just show the count.
        // Let's assume a reasonable max for the progress bar if fetchAll is on.
        currentTask.total = fetchAll ? Math.max(allUsers.length + 200, 1000) : allUsers.length;

        maxId = data.next_max_id;
        hasNextPage = fetchAll && !!maxId;
        pagesFetched++;

        if (pagesFetched > 100) break; 
        if (hasNextPage) await new Promise(r => setTimeout(r, 1000));
    }

    return allUsers;
}

// Load stored data on startup
chrome.storage.local.get(['lastResults', 'lastUserId'], (data) => {
    if (chrome.runtime.lastError) {
        console.error('Lỗi khi tải bộ nhớ:', chrome.runtime.lastError);
        return;
    }
    if (data && data.lastResults) {
        currentTask.results = data.lastResults;
        currentTask.status = 'Đã tải dữ liệu cũ';
    }
});

async function fetchMutuals(userId, count, fetchAll) {
    // 1. Get baseline data from storage
    const storage = await chrome.storage.local.get(['lastFollowerIds', 'knownUsers', 'unfollowerHistory']);
    const lastFollowerIds = storage.lastFollowerIds || [];
    const lastFollowerSet = new Set(lastFollowerIds);
    const knownUsers = storage.knownUsers || {};
    const unfollowerHistory = storage.unfollowerHistory || [];

    // 2. Fetch current data
    const following = await executeFetch(userId, count, fetchAll, 'following');
    const followers = await executeFetch(userId, count, fetchAll, 'followers');

    // 3. Update known users map with current followers and following
    [...following, ...followers].forEach(u => {
        knownUsers[u.id] = {
            id: u.id,
            username: u.username,
            full_name: u.full_name,
            profile_pic_url: u.profile_pic_url,
            is_verified: u.is_verified
        };
    });

    const currentFollowerIds = followers.map(u => u.id);
    const currentFollowerSet = new Set(currentFollowerIds);

    // 4. Identify NEW Unfollowers (In previous scan's list but not in current list)
    let newUnfollowers = [];
    if (lastFollowerIds.length > 0) {
        newUnfollowers = lastFollowerIds
            .filter(id => !currentFollowerSet.has(id))
            .map(id => {
                const userData = knownUsers[id] || { username: `User_${id}` };
                return { ...userData, lostAt: Date.now(), status: 'unfollowed' };
            });
    }

    // 5. Merge with unfollower history (avoid duplicates)
    const existingUnfIds = new Set(unfollowerHistory.map(u => u.id));
    const mergedUnfollowers = [...unfollowerHistory];
    
    newUnfollowers.forEach(u => {
        if (!existingUnfIds.has(u.id)) {
            mergedUnfollowers.push(u);
            existingUnfIds.add(u.id);
        }
    });

    // 6. Intersection/Non-mutuals logic
    const followingIds = new Set(following.map(u => u.id));
    const mutuals = followers.filter(u => followingIds.has(u.id));
    const nonMutuals = following.filter(u => !currentFollowerSet.has(u.id));
    const fans = followers.filter(u => !followingIds.has(u.id));

    // Fetch user info for the dashboard header
    const userInfo = await fetchUserInfo(userId);

    const results = {
        total: mutuals.length,
        users: mutuals, // Maintain backwards compatibility
        nonMutuals: nonMutuals,
        fans: fans,
        unfollowers: mergedUnfollowers, // This now contains history + new
        userId: userId,
        userInfo: userInfo, // Add user info here
        timestamp: Date.now(),
        stats: {
            following: following.length,
            followers: followers.length,
            mutuals: mutuals.length,
            nonMutuals: nonMutuals.length,
            fans: fans.length,
            unfollowers: mergedUnfollowers.length
        }
    };

    // Save to storage
    chrome.storage.local.set({ 
        lastResults: results,
        lastUserId: userId,
        lastFollowerIds: currentFollowerIds,
        knownUsers: knownUsers,
        unfollowerHistory: mergedUnfollowers
    });

    return results;
}

async function unfollowUser(targetId) {
    const cookies = await chrome.cookies.getAll({ url: 'https://www.instagram.com' });
    const csrfCookie = cookies.find(c => c.name === 'csrftoken');
    
    if (!csrfCookie) {
        throw new Error('CSRF Token not found. Please log in to Instagram.');
    }

    const headers = {
        'Accept': '*/*',
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
        'X-Csrftoken': csrfCookie.value,
        'X-Ig-App-Id': '936619743392459',
        'X-Asbd-Id': '359341',
        'X-Instagram-Ajax': '1039210980',
        'Origin': 'https://www.instagram.com',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-origin'
    };

    const body = new URLSearchParams({
        'container_module': 'profile',
        'user_id': targetId
    });

    const url = `https://www.instagram.com/api/v1/friendships/destroy/${targetId}/`;
    
    const response = await fetch(url, { 
        method: 'POST', 
        headers,
        body: body.toString()
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to unfollow: ${response.status}`);
    }

    return await response.json();
}
