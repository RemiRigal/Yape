let xhr = null;

function getCsrfToken(callback) {
    fetch(`${origin}/`, { credentials: 'include' })
        .then(response => response.text())
        .then(html => {
            const match = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/i);
            callback(match ? match[1] : null);
        })
        .catch(() => callback(null));
}

// statusServer ist server-seitig fest auf GET verdrahtet
function getServerStatus(callback) {
    xhr = new XMLHttpRequest();
    xhr.open('GET', `${origin}/api/statusServer`, true);
    xhr.withCredentials = true;
    xhr.onreadystatechange = function() {
        if (xhr.readyState === 4) {
            try {
                if (xhr.status === 404) {
                    if (callback) callback(false, false, 'Server not found');
                    return;
                }
                const response = JSON.parse(xhr.responseText);
                if (xhr.status === 200) {
                    if (callback) callback(true, false, null, response);
                } else if (xhr.status === 403) {
                    if (callback) callback(false, true, 'Unauthorized', response);
                } else if (response.hasOwnProperty('error')) {
                    if (callback) callback(false, false, response.error);
                } else {
                    if (callback) callback(false, false, null, response);
                }
            } catch {
                if (callback) callback(false, false, 'Server unreachable');
            }
        }
    }
    xhr.timeout = 5000;
    xhr.ontimeout = function() {
        if (callback) callback(false, false, 'Server unreachable');
    }
    xhr.send();
}

function login(username, password, callback) {
    // /api/login bleibt POST - laut Quellcode explizit von CSRF ausgenommen (csrf_exempt)
    let xhr = new XMLHttpRequest();
    xhr.open('POST', `${origin}/api/login`, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-type', 'application/x-www-form-urlencoded');
    xhr.onreadystatechange = function() {
        if (xhr.readyState === 4) {
            if (JSON.parse(xhr.responseText) !== false) {
                if (callback) callback(true);
            } else {
                if (callback) callback(false, 'Login failed, invalid credentials');
            }
        }
    }
    xhr.timeout = 5000;
    xhr.ontimeout = function() {
        if (callback) callback(false, 'Login failed, server unreachable');
    }
    xhr.send(`username=${username}&password=${password}`);
}

// statusDownloads ist server-seitig fest auf GET verdrahtet
function getStatusDownloads(callback) {
    let xhr = new XMLHttpRequest();
    xhr.open('GET', `${origin}/api/statusDownloads`, true);
    xhr.withCredentials = true;
    xhr.onreadystatechange = function() {
        if (xhr.readyState === 4) {
            const status = JSON.parse(xhr.responseText);
            if (callback) callback(status);
        }
    }
    xhr.send();
}

// getQueueData ist server-seitig fest auf GET verdrahtet
function getQueueData(callback) {
    let xhr = new XMLHttpRequest();
    xhr.open('GET', `${origin}/api/getQueueData`, true);
    xhr.withCredentials = true;
    xhr.onreadystatechange = function() {
        if (xhr.readyState === 4) {
            const queueData = JSON.parse(xhr.responseText);
            const urls = [];
            queueData.forEach(pack => {
                pack.links.forEach(link => {
                    urls.push(link.url);
                });
            });
            if (callback) callback(urls);
        }
    }
    xhr.send();
}

// getConfigValue ist server-seitig fest auf GET verdrahtet
function getLimitSpeedStatus(callback) {
    let xhr = new XMLHttpRequest();
    xhr.open('GET', `${origin}/api/getConfigValue?category="download"&option="limit_speed"`, true);
    xhr.withCredentials = true;
    xhr.onreadystatechange = function() {
        if (xhr.readyState === 4) {
            const limitSpeed = JSON.parse(xhr.responseText).toLowerCase() === 'true';
            if (callback) callback(limitSpeed);
        }
    }
    xhr.send();
}

// setConfigValue verlangt serverseitig POST -> braucht CSRF-Token
function setLimitSpeedStatus(limitSpeed, callback) {
    getCsrfToken(function(token) {
        let xhr = new XMLHttpRequest();
        xhr.open('POST', `${origin}/api/setConfigValue`, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-type', 'application/x-www-form-urlencoded');
        if (token) xhr.setRequestHeader('X-CSRFToken', token);
        xhr.onreadystatechange = function() {
            if (xhr.readyState === 4) {
                const success = JSON.parse(xhr.responseText);
                if (callback) callback(success);
            }
        }
        xhr.send(`category="download"&option="limit_speed"&value="${limitSpeed}"`);
    });
}

// addPackage verlangt serverseitig POST -> braucht CSRF-Token
function addPackage(name, url, callback) {
    const safeName = name.replace(/[^a-z0-9._\-]/gi, '_');
    getCsrfToken(function(token) {
        let xhr = new XMLHttpRequest();
        xhr.open('POST', `${origin}/api/addPackage`, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-type', 'application/x-www-form-urlencoded');
        if (token) xhr.setRequestHeader('X-CSRFToken', token);
        xhr.onreadystatechange = function() {
            if (xhr.readyState === 4) {
                const response = JSON.parse(xhr.responseText);
                if (response.hasOwnProperty('error')) {
                    if (callback) callback(false, response.error);
                } else {
                    if (callback) callback(true);
                }
            }
        }
        xhr.send(`name="${encodeURIComponent(safeName)}"&links=["${encodeURIComponent(url)}"]`);
    });
}

// checkURLs verlangt serverseitig POST -> braucht CSRF-Token
function checkURL(url, callback) {
    getCsrfToken(function(token) {
        let xhr = new XMLHttpRequest();
        xhr.open('POST', `${origin}/api/checkURLs`, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-type', 'application/x-www-form-urlencoded');
        if (token) xhr.setRequestHeader('X-CSRFToken', token);
        xhr.onreadystatechange = function() {
            if (xhr.readyState === 4) {
                const response = JSON.parse(xhr.responseText);
                if (callback) callback(!response.hasOwnProperty('BasePlugin') && !response.hasOwnProperty('error'));
            }
        }
        xhr.send(`urls=["${encodeURIComponent(url)}"]`);
    });
}
