const cache = new Map();

class CacheManager {
    static get(key) {
        const entry = cache.get(key);
        return entry === undefined ? undefined : entry.value;
    }
    static set(key, value, ttl = 60000) { // افتراضي: دقيقة واحدة
        // إلغاء مؤقت سابق لنفس المفتاح لتجنب تسرّب المؤقتات
        const existing = cache.get(key);
        if (existing && existing._timer) clearTimeout(existing._timer);
        const entry = { value, _timer: null };
        entry._timer = setTimeout(() => cache.delete(key), ttl);
        cache.set(key, entry);
    }
    static clear() {
        for (const entry of cache.values()) {
            if (entry && entry._timer) clearTimeout(entry._timer);
        }
        cache.clear();
    }
}
module.exports = CacheManager;