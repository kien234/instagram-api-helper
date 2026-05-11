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
    chrome.storage.local.get(['showDonate'], (result) => {
        if (result.showDonate === false) {
            const existingPopup = document.getElementById('insta-helper-donate');
            if (existingPopup) {
                existingPopup.remove();
            }
            return;
        }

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
                <span>Hảo tâm trợ cấp đi ạ 🥺</span>
                <button id="closeDonate">×</button>
            </div>
            <div class="meme-wrapper">
                <img src="https://cdn.pixabay.com/animation/2022/10/12/17/32/17-32-55-923_512.gif" alt="Ăn xin online" class="meme-gif">
            </div>
            <p class="meme-text">"Cứu đói Admin với ạ, một ly cafe đá hay gói mì tôm cũng nhận!" 🍜🙏</p>
            <div class="qr-wrapper">
                <img src="https://i.imgur.com/tYcT8EK.png" alt="Donate QR" class="qr-img">
            </div>
        </div>
        <style>
            #insta-helper-donate {
                position: fixed;
                bottom: 20px;
                left: 20px;
                z-index: 2147483647;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            }
            #insta-helper-donate.inline-mode {
                position: relative;
                bottom: auto;
                left: auto;
                margin-bottom: 20px;
                width: 100%;
                display: flex;
                justify-content: center;
                animation: popIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            }
            .donate-full-popup {
                width: 260px;
                background: rgba(255, 255, 255, 0.95);
                backdrop-filter: blur(15px);
                border-radius: 16px;
                padding: 16px;
                box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                display: flex;
                flex-direction: column;
                align-items: center;
                text-align: center;
                border: 2px solid #ff4d4f;
                transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                animation: slideInLeft 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            }
            #insta-helper-donate.inline-mode .donate-full-popup {
                animation: none; /* Disable slide animation when inline */
                width: 100%;
                max-width: 350px;
            }
            @keyframes slideInLeft {
                from { opacity: 0; transform: translateX(-50px) scale(0.9); }
                to { opacity: 1; transform: translateX(0) scale(1); }
            }
            @keyframes popIn {
                from { opacity: 0; transform: scale(0.95); }
                to { opacity: 1; transform: scale(1); }
            }
            .donate-header {
                width: 100%;
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 12px;
                font-size: 13px;
                font-weight: 800;
                color: #ff4d4f;
                text-transform: uppercase;
            }
            .donate-header button {
                border: none;
                background: rgba(255, 77, 79, 0.1);
                width: 24px;
                height: 24px;
                border-radius: 50%;
                font-size: 16px;
                cursor: pointer;
                color: #ff4d4f;
                display: flex;
                justify-content: center;
                align-items: center;
                transition: all 0.2s;
            }
            .donate-header button:hover {
                background: #ff4d4f;
                color: white;
                transform: scale(1.1) rotate(90deg);
            }
            .meme-wrapper {
                width: 100%;
                border-radius: 12px;
                overflow: hidden;
                margin-bottom: 8px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                background: #000;
            }
            .meme-gif {
                width: 100%;
                height: 120px;
                object-fit: cover;
                display: block;
            }
            .meme-text {
                font-size: 12px;
                font-weight: 600;
                color: #555;
                margin: 0 0 12px 0;
                line-height: 1.4;
                font-style: italic;
            }
            .qr-wrapper {
                width: 100%;
                background: white;
                padding: 6px;
                border-radius: 12px;
                box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                border: 1px dashed #ccc;
            }
            .qr-img {
                width: 100%;
                display: block;
                border-radius: 8px;
            }
            .donate-full-popup:hover {
                transform: scale(1.03) translateY(-5px);
                border-color: #ff7875;
                box-shadow: 0 15px 50px rgba(255, 77, 79, 0.3);
            }
        </style>
    `;

    // Try to find the insights link to inject above it
    const insightsLink = document.querySelector('a[href*="/accounts/insights/"]');
    if (insightsLink) {
        // Climb up the DOM tree to find a good container block to insert before
        let container = insightsLink.parentElement;
        for (let i = 0; i < 4; i++) { // Go up a few levels to get a main block
            if (container && container.tagName !== 'SECTION' && container.parentElement) {
                container = container.parentElement;
            } else {
                break;
            }
        }
        
        if (container && container.parentElement) {
            div.classList.add('inline-mode');
            container.parentElement.insertBefore(div, container);
        } else {
            document.body.appendChild(div);
        }
    } else {
        // Fallback to fixed corner if no insights link is found
        document.body.appendChild(div);
    }

    const full = div.querySelector('#donateFull');
    const close = div.querySelector('#closeDonate');

    close.onclick = (e) => {
        e.stopPropagation();
        full.style.opacity = '0';
        setTimeout(() => {
            full.style.display = 'none';
        }, 300);
    };
    });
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

