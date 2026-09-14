importScripts('js/storage.js');

const notify = function(title, message) {
    return chrome.notifications.create('', {
        type: 'basic',
        title: title || 'Yape',
        message: message || '',
        iconUrl: './images/icon.png',
    });
}

const loadToastr = function(tab, callback) {
    chrome.scripting.insertCSS({
        target: {tabId: tab.id},
        files: ['css/toastr.min.css']
    }, function() {
        chrome.scripting.executeScript({
            target: {tabId: tab.id},
            files: ['js/lib/jquery-3.5.1.min.js', 'js/lib/toastr.min.js']
        }, function() {
            chrome.scripting.executeScript({
                target: {tabId: tab.id},
                func: () => {
                    toastr.options = {
                        closeButton: false,
                        newestOnTop: false,
                        progressBar: false,
                        positionClass: 'toastr-top-right',
                        containerId: 'toastr-container',
                        toastClass: 'toastr',
                        iconClasses: {
                            error: 'toastr-error',
                            info: 'toastr-info',
                            success: 'toastr-success',
                            warning: 'toastr-warning'
                        },
                        iconClass: 'toastr-info',
                        titleClass: 'toastr-title',
                        messageClass: 'toastr-message',
                        closeClass: 'toastr-close-button',
                        timeOut: 8000
                    };
                }
            }, function() {
                callback();
            });
        });
    });
}

const sendToast = function(tab, type, message) {
    chrome.scripting.executeScript({
        target: {tabId: tab.id},
        func: (type, message) => {
            toastr.remove();
            toastr[type](message);
        },
        args: [type, message]
    });
}

// Holt den CSRF-Token aus dem <meta name="csrf-token"> Tag der pyLoad-Startseite.
// checkURLs/addPackage verlangen serverseitig zwingend POST, und POST wird ohne
// gueltigen Token von pyload-ng mit 400 (CSRF) abgelehnt.
const getCsrfToken = function() {
    return fetch(`${origin}/`, { credentials: 'include' })
        .then(response => response.text())
        .then(html => {
            const match = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/i);
            return match ? match[1] : null;
        })
        .catch(() => null);
}

const downloadLink = function(info, tab) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000)
    // statusServer -> muss GET sein (server-seitig fest verdrahtet)
    fetch(`${origin}/api/statusServer`, { signal: controller.signal, credentials: 'include' })
        .then(response => response.json())
        .then(json => {
            clearTimeout(timeoutId);
            if (json.hasOwnProperty('error')) {
                if (json.error === 'Forbidden') sendToast(tab, 'error', `Invalid credentials, make sure you are logged in`);
                else sendToast(tab, 'error', `Server unreachable`);
                return;
            }
            getCsrfToken().then(token => {
                const csrfHeaders = token ? { 'X-CSRFToken': token, 'Content-type': 'application/x-www-form-urlencoded' } : { 'Content-type': 'application/x-www-form-urlencoded' };
                // checkURLs -> muss POST sein (server-seitig fest verdrahtet)
                fetch(`${origin}/api/checkURLs`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: csrfHeaders,
                    body: `urls=["${encodeURIComponent(info.linkUrl)}"]`
                })
                    .then(response => response.json())
                    .then(json => {
                        if (json.hasOwnProperty('error')) {
                            sendToast(tab, 'error', `Error checking url: ${json.error}`);
                            return;
                        }
                        const safeName = encodeURIComponent(info.linkUrl.replace(/[^a-z0-9._\-]/gi, '_'));
                        // addPackage -> muss POST sein (server-seitig fest verdrahtet)
                        fetch(`${origin}/api/addPackage`, {
                            method: 'POST',
                            credentials: 'include',
                            headers: csrfHeaders,
                            body: `name="${safeName}"&links=["${encodeURIComponent(info.linkUrl)}"]`
                        })
                            .then(response => response.json())
                            .then(json => {
                                if (json.hasOwnProperty('error')) {
                                    sendToast(tab, 'error', `Error requesting download: ${json.error}`);
                                    return;
                                }
                                sendToast(tab, 'success', 'Download added successfully');
                            });
                    });
            });
        })
        .catch(e => sendToast(tab, 'error', `Server unreachable`));
}

chrome.runtime.onInstalled.addListener( () => {
    chrome.contextMenus.create({
        id: 'yape',
        title: 'Download with Yape',
        contexts:['link']
    });
});

chrome.runtime.onMessage.addListener( data => {
    if (data.type === 'notification') {
        notify(data.title, data.message);
    }
});

chrome.contextMenus.onClicked.addListener( ( info, tab ) => {
    if ('yape' === info.menuItemId) {
        loadToastr(tab, function() {
            pullStoredData(function() {
                sendToast(tab, 'info', 'Requesting download...');
                downloadLink(info, tab);
            });
        });
    }
} );
