// content.js
// Try to extract Instagram User ID from the page context

function extractUserId() {
    // 1. Try to find in sharedData
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
        if (script.textContent.includes('profilePage_')) {
            const match = script.textContent.match(/"profilePage_(\d+)"/);
            if (match) return match[1];
        }
    }

    // 2. Try to find in meta tags
    const meta = document.querySelector('meta[property="al:ios:url"]');
    if (meta) {
        const match = meta.content.match(/user\?id=(\d+)/);
        if (match) return match[1];
    }

    return null;
}

// Donation Popup Implementation
function createDonatePopup() {
    if (document.getElementById('insta-helper-donate')) {
        const full = document.getElementById('donateFull');
        if (full) {
            full.style.display = 'flex';
            full.style.opacity = '1';
        }
        return;
    }

    const div = document.createElement('div');
    div.id = 'insta-helper-donate';
    div.innerHTML = `
        <div class="donate-full-popup" id="donateFull">
            <div class="donate-header">
                <span>Ủng hộ tác giả ❤️</span>
                <button id="closeDonate">×</button>
            </div>
            <div class="qr-wrapper">
                <img src="https://i.imgur.com/tYcT8EK.png" alt="Donate QR">
            </div>
            <p>Cảm ơn bạn đã sử dụng! 🙏</p>
        </div>
        <style>
            #insta-helper-donate {
                position: fixed;
                bottom: 20px;
                left: 20px;
                z-index: 2147483647;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            }
            .donate-full-popup {
                width: 160px;
                background: rgba(255, 255, 255, 0.9);
                backdrop-filter: blur(10px);
                border-radius: 12px;
                padding: 12px;
                box-shadow: 0 8px 32px rgba(0,0,0,0.15);
                display: flex;
                flex-direction: column;
                align-items: center;
                text-align: center;
                border: 1px solid rgba(255, 255, 255, 0.3);
                transition: all 0.3s ease;
                animation: slideInLeft 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            }
            @keyframes slideInLeft {
                from { opacity: 0; transform: translateX(-50px); }
                to { opacity: 1; transform: translateX(0); }
            }
            .donate-header {
                width: 100%;
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 8px;
                font-size: 11px;
                font-weight: bold;
                color: #333;
            }
            .donate-header button {
                border: none;
                background: rgba(0,0,0,0.05);
                width: 18px;
                height: 18px;
                border-radius: 50%;
                font-size: 14px;
                cursor: pointer;
                color: #666;
                display: flex;
                justify-content: center;
                align-items: center;
            }
            .qr-wrapper {
                width: 100%;
                background: white;
                padding: 5px;
                border-radius: 8px;
                margin-bottom: 8px;
            }
            .donate-full-popup img {
                width: 100%;
                display: block;
                border-radius: 4px;
            }
            .donate-full-popup p {
                font-size: 10px;
                color: #555;
                margin: 0;
                font-weight: 500;
            }
            .donate-full-popup:hover {
                transform: scale(1.05);
                background: white;
            }
        </style>
    `;
    document.body.appendChild(div);

    const full = div.querySelector('#donateFull');
    const close = div.querySelector('#closeDonate');

    close.onclick = (e) => {
        e.stopPropagation();
        full.style.opacity = '0';
        setTimeout(() => {
            full.style.display = 'none';
        }, 300);
    };
}

// Listen for messages from the popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getProfileId') {
        const userId = extractUserId();
        sendResponse({ userId });
    }
    if (request.action === 'showDonate') {
        createDonatePopup();
    }
});

// Auto create on load
if (document.readyState === 'complete') {
    createDonatePopup();
} else {
    window.addEventListener('load', createDonatePopup);
}

