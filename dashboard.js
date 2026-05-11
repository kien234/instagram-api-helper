document.addEventListener('DOMContentLoaded', () => {
    let USERS = [];
    let currentTab = 'all';

    const STATUS_MAP = {
        'mutual': ['Bạn chung', 'mutual'],
        'non-mutual': ['Không follow lại', 'non-mutual'],
        'fan': ['Fan', 'fan'],
        'unfollowed': ['Đã hủy follow', 'unfollowed']
    };

    const COLORS = ['#833ab4', '#fd1d1d', '#fcb045', '#1da1f2', '#25d366', '#e91e8c', '#ff6b35', '#6c5ce7'];
    function getColor(u) { return COLORS[u.charCodeAt(0) % COLORS.length]; }

    const tbody = document.getElementById('tbody');
    const emptyState = document.getElementById('emptyState');
    const searchInput = document.getElementById('searchInput');
    const nav = document.getElementById('nav');
    const exportBtn = document.getElementById('exportBtn');
    const showCount = document.getElementById('showCount');
    const totalCount = document.getElementById('totalCount');
    const refreshBtn = document.getElementById('refreshBtn');

    // Navigation logic
    nav.addEventListener('click', e => {
        const item = e.target.closest('.nav-item');
        if (!item) return;
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        currentTab = item.dataset.tab;
        render();
    });

    // Search logic
    searchInput.addEventListener('input', render);

    // Export logic
    exportBtn.addEventListener('click', exportCSV);

    // Refresh logic
    refreshBtn.addEventListener('click', () => {
        refreshBtn.classList.add('ti-spin'); // Simple animation hint
        init().finally(() => {
            setTimeout(() => refreshBtn.classList.remove('ti-spin'), 500);
        });
    });

    // Bulk Unfollow Logic
    const bulkBtn = document.getElementById('bulkUnfollowBtn');
    if (bulkBtn) {
        bulkBtn.addEventListener('click', async () => {
            const nonMutuals = USERS.filter(u => u.status === 'non-mutual');
            if (nonMutuals.length === 0) return;
            
            const delayStr = prompt('Nhập delay (giây) giữa mỗi lần hủy follow (Khuyến nghị: 3-5):', '3');
            if (delayStr === null) return;
            const delay = parseInt(delayStr) || 3;
            
            const confirmClean = confirm(`Bạn có chắc chắn muốn hủy theo dõi ${nonMutuals.length} người không?\nQuá trình này sẽ chạy NGẦM và bạn có thể theo dõi tiến độ ở Popup của Extension.`);
            if (!confirmClean) return;

            try {
                bulkBtn.innerHTML = '<i class="ti ti-loader ti-spin"></i> Đang chạy...';
                bulkBtn.disabled = true;
                
                await chrome.runtime.sendMessage({ 
                    action: 'startUnfollow', 
                    users: nonMutuals, 
                    delay: delay 
                });
                
                alert('Đã bắt đầu tiến trình hủy follow ngầm. Vui lòng mở Popup của extension (nút trên thanh công cụ) để xem tiến độ.');
            } catch (e) {
                console.error(e);
                alert('Có lỗi xảy ra: ' + e.message);
                bulkBtn.innerHTML = '<i class="ti ti-user-minus"></i> Hủy follow (<span id="bulkUnfollowCount">' + nonMutuals.length + '</span>)';
                bulkBtn.disabled = false;
            }
        });
    }

    async function init() {
        console.log('[InstaHelper] Đang khởi tạo Bảng điều khiển...');
        try {
            const storage = await chrome.storage.local.get(['lastResults', 'lastUserId']);
            console.log('[InstaHelper] Dữ liệu storage thô:', storage);
            
            if (storage && storage.lastResults) {
                const data = storage.lastResults;
                console.log('[InstaHelper] Đã tìm thấy lastResults:', data);
                
                const mutuals = (data.users || []).map(u => ({ ...u, status: 'mutual' }));
                const nonMutuals = (data.nonMutuals || []).map(u => ({ ...u, status: 'non-mutual' }));
                const fans = (data.fans || []).map(u => ({ ...u, status: 'fan' }));
                const unfollowers = (data.unfollowers || []).map(u => ({ ...u, status: 'unfollowed' }));

                USERS = [...mutuals, ...nonMutuals, ...fans, ...unfollowers];
                console.log('[InstaHelper] Tổng số người dùng đã ánh xạ:', USERS.length);
                
                if (data.userInfo) {
                    document.getElementById('selfName').textContent = data.userInfo.full_name || data.userInfo.username;
                    document.getElementById('selfHandle').textContent = '@' + data.userInfo.username;
                    if (data.userInfo.profile_pic_url) {
                        document.getElementById('selfAvatar').innerHTML = `<img src="${data.userInfo.profile_pic_url}" crossorigin="anonymous" referrerpolicy="no-referrer">`;
                    } else {
                        document.getElementById('selfAvatar').textContent = data.userInfo.username.substring(0, 2).toUpperCase();
                    }
                } else if (data.userId || storage.lastUserId) {
                    const id = data.userId || storage.lastUserId;
                    document.getElementById('selfName').textContent = 'ID Người dùng: ' + id;
                    document.getElementById('selfHandle').textContent = '@' + id;
                }
            } else {
                console.warn('[InstaHelper] Không tìm thấy lastResults trong bộ nhớ. Vui lòng chạy phân tích từ popup của extension trước.');
                USERS = [];
            }
        } catch (err) {
            console.error('[InstaHelper] Lỗi khi tải dữ liệu từ bộ nhớ:', err);
        }
        
        updateBadges();
        render();
    }

    function filteredUsers() {
        const q = searchInput.value.toLowerCase();
        return USERS.filter(u => {
            const tabOk = currentTab === 'all' ||
                (currentTab === 'non-mutuals' && u.status === 'non-mutual') ||
                (currentTab === 'fans' && u.status === 'fan') ||
                (currentTab === 'unfollowers' && u.status === 'unfollowed');
            const username = u.username || '';
            const fullname = u.full_name || '';
            const qOk = !q || username.toLowerCase().includes(q) || fullname.toLowerCase().includes(q);
            return tabOk && qOk;
        });
    }

    function updateBadges() {
        document.getElementById('b-all').textContent = USERS.length;
        const nonMutualsCount = USERS.filter(u => u.status === 'non-mutual').length;
        document.getElementById('b-non').textContent = nonMutualsCount;
        document.getElementById('b-fans').textContent = USERS.filter(u => u.status === 'fan').length;
        document.getElementById('b-unf').textContent = USERS.filter(u => u.status === 'unfollowed').length;
        totalCount.textContent = USERS.length;

        const bulkBtn = document.getElementById('bulkUnfollowBtn');
        const bulkCount = document.getElementById('bulkUnfollowCount');
        if (bulkBtn && bulkCount) {
            if (nonMutualsCount > 0) {
                bulkBtn.classList.remove('hidden');
                bulkCount.textContent = nonMutualsCount;
            } else {
                bulkBtn.classList.add('hidden');
            }
        }
    }

    function render() {
        const data = filteredUsers();
        showCount.textContent = data.length;
        
        if (!data.length) { 
            tbody.innerHTML = ''; 
            emptyState.style.display = 'block'; 
            return; 
        }
        
        emptyState.style.display = 'none';
        tbody.innerHTML = '';
        
        data.forEach((u, i) => {
            const [lbl, c] = STATUS_MAP[u.status];
            const col = getColor(u.username || 'U');
            const fullname = u.full_name || '';
            const initials = fullname ? fullname.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : (u.username ? u.username[0].toUpperCase() : 'U');
            
            

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="color:var(--color-text-tertiary);font-size:12px">${i + 1}</td>
                <td>
                    <div class="user-cell">
                        <div class="mini-avatar" style="background:${col}22;color:${col}">
                            <span class="avatar-initials">${initials}</span>
                            ${u.profile_pic_url 
                                ? `<img src="${u.profile_pic_url}" class="avatar-img" referrerpolicy="no-referrer" crossorigin="anonymous">` 
                                : ''
                            }
                        </div>
                        <div>
                            <div class="user-handle">
                                ${u.username}
                                ${u.is_verified ? '<i class="ti ti-circle-check-filled" style="color:#1877f2;font-size:14px"></i>' : ''}
                            </div>
                            <div class="user-fullname">${fullname}</div>
                        </div>
                    </div>
                </td>
                <td><span class="tag ${c}"><i class="ti ti-circle-filled" style="font-size:8px"></i>${lbl}</span></td>
                <td>
                    <div class="action-row">
                        ${u.status === 'non-mutual' ? `
                        <button class="act-btn unfollow-user" title="Hủy follow" style="color: #ff453a; border-color: rgba(255,69,58,0.3); background: rgba(255,69,58,0.1);">
                            <i class="ti ti-user-minus"></i>
                        </button>
                        ` : ''}
                        <button class="act-btn view-profile" title="Xem profile">
                            <i class="ti ti-external-link"></i>
                        </button>
                        <button class="act-btn copy-user" title="Sao chép Username">
                            <i class="ti ti-copy"></i>
                        </button>
                    </div>
                </td>
            `;

            // Event listeners for dynamic buttons
            const unfBtn = tr.querySelector('.unfollow-user');
            if (unfBtn) {
                unfBtn.addEventListener('click', async () => {
                    const confirmClean = confirm(`Bạn có muốn hủy theo dõi ${u.username}?`);
                    if (!confirmClean) return;

                    try {
                        unfBtn.innerHTML = '<i class="ti ti-loader ti-spin"></i>';
                        unfBtn.disabled = true;
                        
                        await chrome.runtime.sendMessage({ 
                            action: 'startUnfollow', 
                            users: [u], 
                            delay: 0 
                        });
                        
                        // Update UI optimistically
                        u.status = 'unfollowed';
                        updateBadges();
                        render();
                    } catch (e) {
                        console.error(e);
                        alert('Lỗi: ' + e.message);
                        unfBtn.innerHTML = '<i class="ti ti-user-minus"></i>';
                        unfBtn.disabled = false;
                    }
                });
            }

            tr.querySelector('.view-profile').addEventListener('click', () => {
                window.open(`https://instagram.com/${u.username}`, '_blank');
            });
            tr.querySelector('.copy-user').addEventListener('click', () => {
                navigator.clipboard.writeText(u.username).then(() => {
                    alert('Đã sao chép: ' + u.username);
                });
            });
            
            // Handle image error
            const img = tr.querySelector('.avatar-img');
            if (img) {
                img.addEventListener('error', (e) => {
                    img.style.opacity = '0'; // Hide it gracefully
                });
            }

            tbody.appendChild(tr);
        });
    }

    function exportCSV() {
        const headers = ['#', 'Username', 'Họ tên', 'Trạng thái'];
        const rows = [headers.join(',')];
        
        USERS.forEach((u, i) => {
            const [lbl] = STATUS_MAP[u.status];
            rows.push([i + 1, u.username, `"${u.full_name || ''}"`, lbl].join(','));
        });
        
        const csv = "\ufeff" + rows.join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'instagram_data.csv';
        a.click();
    }

    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && (changes.lastResults || changes.lastUserId)) {
            init();
        }
    });

    init();
});
