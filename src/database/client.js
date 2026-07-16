// src/database/client.js
const { PrismaClient } = require('@prisma/client');

// إنشاء نسخة واحدة من العميل لمنع استنزاف الذاكرة (Singleton Pattern)
const prisma = new PrismaClient();

module.exports = prisma;