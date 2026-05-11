document.addEventListener('DOMContentLoaded', async () => {
    const userIdInput = document.getElementById('userId');
    const countInput = document.getElementById('count');
    const fetchBtn = document.getElementById('fetchBtn');
    const loader = document.getElementById('loader');
    const btnText = fetchBtn.querySelector('.btn-text');
    const statusBadge = document.getElementById('statusBadge');
    const resultsContainer = document.getElementById('resultsContainer');
    const jsonDisplay = document.getElementById('jsonDisplay');
    const copyBtn = document.getElementById('copyBtn');
    const copyUsernamesBtn = document.getElementById('copyUsernamesBtn');
    const searchInput = document.getElementById('searchInput');
    const visibleCount = document.getElementById('visibleCount');
    const detailedStats = document.getElementById('detailedStats');
    const countPrivate = document.getElementById('countPrivate');
    const countVerified = document.getElementById('countVerified');
    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.getElementById('progressBar');
    const progressPercent = document.getElementById('progressPercent');
    const progressText = document.getElementById('progressText');

    // Menu Toggle Logic
    const menuBtn = document.getElementById('menuBtn');
    const closeMenu = document.getElementById('closeMenu');
    const sideMenu = document.getElementById('sideMenu');
    const menuOverlay = document.getElementById('menuOverlay');

    const toggleMenu = (isActive) => {
        sideMenu.classList.toggle('active', isActive);
        menuOverlay.classList.toggle('active', isActive);
    };

    menuBtn.addEventListener('click', () => toggleMenu(true));
    closeMenu.addEventListener('click', () => toggleMenu(false));
    menuOverlay.addEventListener('click', () => toggleMenu(false));

    const downloadBtn = document.getElementById('downloadBtn');
    const openDashboardBtn = document.getElementById('openDashboardBtn');
    let lastFetchedData = null;

    // View Management
    const views = {
        home: document.getElementById('viewHome'),
        instructions: document.getElementById('viewInstructions'),
        settings: document.getElementById('viewSettings'),
        support: document.getElementById('viewSupport')
    };

    const switchView = (viewName) => {
        Object.values(views).forEach(v => v.classList.add('hidden'));
        views[viewName].classList.remove('hidden');
        toggleMenu(false);
    };

    document.getElementById('menuInstructions').addEventListener('click', () => switchView('instructions'));
    document.getElementById('menuSettings').addEventListener('click', () => switchView('settings'));
    document.getElementById('menuSupport').addEventListener('click', () => {
        switchView('support');
        // Trigger donate on page too
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0] && tabs[0].url.includes('instagram.com')) {
                chrome.tabs.sendMessage(tabs[0].id, { action: 'showDonate' }).catch(() => {});
            }
        });
    });

    // Logo click goes home
    document.querySelector('.logo-container').addEventListener('click', () => switchView('home'));

    // 1. Try to auto-detect User ID
    try {
        // First try to get ID from current tab (if on a profile page)
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.url.includes('instagram.com')) {
            try {
                const contentResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getProfileId' });
                if (contentResponse && contentResponse.userId) {
                    userIdInput.value = contentResponse.userId;
                    userIdInput.removeAttribute('readonly');
                    updateStatus('Đã phát hiện Profile', false);
                }
            } catch (err) {
                console.log('Content script not ready or not on profile page');
            }
        }

        // If still empty, try to get self ID from cookies
        if (!userIdInput.value) {
            const response = await chrome.runtime.sendMessage({ action: 'getUserId' });
            if (response && response.userId) {
                userIdInput.value = response.userId;
                userIdInput.removeAttribute('readonly');
                updateStatus('Đã đăng nhập', false);
            } else {
                updateStatus('Cần đăng nhập', true);
                userIdInput.placeholder = 'Vui lòng đăng nhập Instagram';
            }
        }

        // Sync with background task on startup
        syncTaskStatus();
        setInterval(syncTaskStatus, 1000); // Poll every second while popup is open

        // Trigger donate popup on the page every time extension is opened
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0] && tabs[0].url.includes('instagram.com')) {
                chrome.tabs.sendMessage(tabs[0].id, { action: 'showDonate' }).catch(() => {});
            }
        });
    } catch (e) {
        console.error('Failed to get user ID:', e);
    }

    const stopBtn = document.getElementById('stopBtn');

    async function syncTaskStatus() {
        const status = await chrome.runtime.sendMessage({ action: 'getTaskStatus' });
        if (!status) return;

        if (status.active) {
            setLoading(true);
            updateStatus(status.status, false);
            stopBtn.classList.remove('hidden');
            fetchBtn.classList.add('hidden');
            
            // Update Progress Bar
            if (status.total > 0) {
                progressContainer.classList.remove('hidden');
                const percent = Math.round((status.progress / status.total) * 100);
                progressBar.style.width = `${percent}%`;
                progressPercent.textContent = `${percent}%`;
                progressText.textContent = status.type === 'unfollow' ? 'Đang hủy theo dõi...' : 'Đang tải dữ liệu...';
            }

            if (status.type === 'unfollow') {
                cleanBtn.classList.remove('hidden');
                cleanBtn.disabled = true;
                cleanBtn.querySelector('.btn-text').textContent = status.status;
                cleanLoader.style.display = 'block';
            }
        } else {
            stopBtn.classList.add('hidden');
            fetchBtn.classList.remove('hidden');
            progressContainer.classList.add('hidden');
            // Task finished or inactive
            if (status.type === 'fetch' && status.results && !lastFetchedData) {
                lastFetchedData = status.results;
                nonMutualsToClean = lastFetchedData.nonMutuals || [];
                updateStats(lastFetchedData);
                resultsContainer.classList.remove('hidden');
                
                if (lastFetchedData.timestamp) {
                    const date = new Date(lastFetchedData.timestamp).toLocaleString();
                    updateStatus(`Dữ liệu cũ (${date})`, false);
                }
            } else if (!status.active && status.results && !lastFetchedData) {
                // Initial load of stored data
                lastFetchedData = status.results;
                nonMutualsToClean = lastFetchedData.nonMutuals || [];
                updateStats(lastFetchedData);
                resultsContainer.classList.remove('hidden');
                
                if (lastFetchedData.timestamp) {
                    const date = new Date(lastFetchedData.timestamp).toLocaleString();
                    updateStatus(`Dữ liệu cũ (${date})`, false);
                }
            }
            
            if (status.type === 'unfollow') {
                cleanLoader.style.display = 'none';
                cleanBtn.disabled = false;
                if (status.status.includes('Đã xong')) {
                    updateStatus(status.status, false);
                    cleanBtn.classList.add('hidden');
                }
            }
            
            if (status.status === 'Sẵn sàng' || status.status.includes('hoàn tất') || status.status.includes('Đã xong')) {
                 setLoading(false);
            }
        }
    }

    stopBtn.addEventListener('click', async () => {
        await chrome.runtime.sendMessage({ action: 'stopTask' });
        syncTaskStatus();
    });

    const clearStorageBtn = document.getElementById('clearStorageBtn');
    clearStorageBtn.addEventListener('click', async () => {
        if (confirm('Bạn có chắc chắn muốn xóa toàn bộ dữ liệu đã lưu không?')) {
            await chrome.storage.local.clear();
            location.reload();
        }
    });

    const countFriends = document.getElementById('countFriends');
    const countFans = document.getElementById('countFans');
    const countUnfollowed = document.getElementById('countUnfollowed');
    const countFollowers = document.getElementById('countFollowers');
    const countFollowing = document.getElementById('countFollowing');
    const statsGrid = document.getElementById('statsGrid');

    function updateStats(data) {
        if (data.stats) {
            countFollowers.textContent = data.stats.followers;
            countFollowing.textContent = data.stats.following;
            countFriends.textContent = data.stats.mutuals;
            countFans.textContent = data.stats.fans || 0;
            countUnfollowed.textContent = data.stats.unfollowers || 0;
            statsGrid.classList.remove('hidden');

            const privateCount = data.users.filter(u => u.is_private).length;
            const verifiedCount = data.users.filter(u => u.is_verified).length;
            countPrivate.textContent = privateCount;
            countVerified.textContent = verifiedCount;
            detailedStats.classList.remove('hidden');

            if (nonMutualsToClean.length > 0) {
                cleanBtn.querySelector('.btn-text').textContent = `Hủy theo dõi ${nonMutualsToClean.length} người`;
                cleanBtn.classList.remove('hidden');
            }
        }
    }

    userIdInput.addEventListener('click', () => {
        if (userIdInput.hasAttribute('readonly')) {
            updateStatus('Đang thử lấy lại ID...', false);
            location.reload(); // Quick way to re-run detection
        }
    });

    // 2. Fetch Logic

    const cleanBtn = document.getElementById('cleanBtn');
    const cleanLoader = document.getElementById('cleanLoader');
    let nonMutualsToClean = [];

    fetchBtn.addEventListener('click', async () => {
        const userId = userIdInput.value;
        const count = countInput.value;
        if (!userId) {
            updateStatus('Thiếu ID', true);
            return;
        }

        const fetchAll = document.getElementById('fetchAll').checked;

        // UI Loading state
        setLoading(true);
        updateStatus('Đang phân tích tài khoản...', false);
        resultsContainer.classList.add('hidden');
        statsGrid.classList.add('hidden');
        cleanBtn.classList.add('hidden');

        try {
            const result = await chrome.runtime.sendMessage({
                action: 'fetchData',
                userId,
                count,
                fetchAll,
                type: 'mutuals' // Always fetch mutuals to get all data
            });

            if (result.success) {
                lastFetchedData = result.data;
                nonMutualsToClean = result.data.nonMutuals || [];
                updateStats(result.data);
                resultsContainer.classList.remove('hidden');
                updateStatus('Phân tích hoàn tất', false);
            } else {
                updateStatus('Lỗi', true);
                resultsContainer.classList.remove('hidden');
            }
        } catch (error) {
            updateStatus('Lỗi Runtime', true);
            console.error(error);
        } finally {
            setLoading(false);
        }
    });

    cleanBtn.addEventListener('click', async () => {
        if (nonMutualsToClean.length === 0) return;
        
        const delayInSeconds = parseInt(document.getElementById('delay').value) || 3;
        const confirmClean = confirm(`Bạn có chắc chắn muốn hủy theo dõi ${nonMutualsToClean.length} người? Quá trình này sẽ chạy NGẦM ngay cả khi bạn đóng cửa sổ này.`);
        if (!confirmClean) return;

        try {
            await chrome.runtime.sendMessage({ 
                action: 'startUnfollow', 
                users: nonMutualsToClean, 
                delay: delayInSeconds 
            });
            syncTaskStatus();
        } catch (e) {
            console.error(e);
        }
    });

    const mainDashboardBtn = document.getElementById('mainDashboardBtn');
    if (mainDashboardBtn) {
        mainDashboardBtn.addEventListener('click', () => {
            chrome.tabs.create({ url: 'dashboard.html' });
        });
    }

    function setLoading(isLoading) {
        fetchBtn.disabled = isLoading;
        loader.style.display = isLoading ? 'block' : 'none';
        btnText.textContent = isLoading ? 'Đang xử lý...' : 'Bắt đầu phân tích';
        if (isLoading) {
            detailedStats.classList.add('hidden');
        }
    }

    function updateStatus(text, isError) {
        statusBadge.textContent = text;
        if (isError) {
            statusBadge.classList.add('error');
        } else {
            statusBadge.classList.remove('error');
        }
    }

    // Donate Toggle Logic
    const toggleDonate = document.getElementById('toggleDonate');
    if (toggleDonate) {
        chrome.storage.local.get(['showDonate'], (result) => {
            if (result.showDonate !== undefined) {
                toggleDonate.checked = result.showDonate;
            }
        });
        toggleDonate.addEventListener('change', (e) => {
            chrome.storage.local.set({ showDonate: e.target.checked });
        });
    }
});
