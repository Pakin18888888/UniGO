'use strict';
const DAY = 24 * 60 * 60 * 1000;
function startLifetime(session, rememberMe) {
    session.rememberMe = rememberMe;
    session.expiresAt = Math.floor(Date.now() / 1000) * 1000 + (rememberMe ? 30 : 1) * DAY;
    fixCookie(session);
}
function fixCookie(session) {
    if (!session?.expiresAt) return;
    session.cookie.expires = session.rememberMe ? new Date(session.expiresAt) : null;
    // express-session touches cookies just before sending headers.
    Object.defineProperty(session, 'touch', { configurable: true, value() { return this; } });
}
function withAbsoluteExpiry(Store) {
    return class extends Store {
        set(id, session, callback) {
            if (!session.expiresAt) return super.set(id, session, callback);
            // mysql-store uses cookie.expires to compute its indexed expiry.
            return super.set(id, { ...session, cookie: { ...session.cookie.data, expires: new Date(session.expiresAt) } }, callback);
        }
        get(id, callback) {
            if (typeof callback !== 'function') {
                return new Promise((resolve, reject) => this.get(id, (error, saved) => error ? reject(error) : resolve(saved)));
            }
            return super.get(id, (err, saved) => {
                if (err) return callback(err);
                if (saved?.expiresAt && saved.expiresAt <= Date.now()) return callback(null, null);
                if (saved?.expiresAt && !saved.rememberMe) saved.cookie.expires = null;
                callback(err, saved);
            });
        }
    };
}
module.exports = { DAY, startLifetime, fixCookie, withAbsoluteExpiry };
