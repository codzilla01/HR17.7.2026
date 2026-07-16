const cache = new Map();

class CacheManager {
    static get(key) {
        return cache.get(key);
    }
    static set(key, value, ttl = 60000) { // افتراضي: دقيقة واحدة
        cache.set(key, value);
        setTimeout(() => cache.delete(key), ttl);
    }
}
module.exports = CacheManager;