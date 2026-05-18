const express = require('express')
const multer = require('multer')
const pdf = require('pdf-parse')
const fs = require('fs')
const { PrismaClient } = require('@prisma/client')
const auth = require('../middleware/auth')

const router = express.Router()
const prisma = new PrismaClient()
const upload = multer({ dest: 'uploads/' })

// Upload document
router.post('/upload', auth, upload.single('file'), async (req, res) => {
  try {
    const { botId } = req.body
    const bot = await prisma.bot.findFirst({ where: { id: botId, userId: req.user.id } })
    if (!bot) return res.status(404).json({ error: 'Бот не найден' })
    if (!req.file) return res.status(400).json({ error: 'Файл не загружен' })

    let content = ''
    const filename = req.file.originalname

    if (req.file.mimetype === 'application/pdf') {
      const buffer = fs.readFileSync(req.file.path)
      const data = await pdf(buffer)
      content = data.text
    } else {
      content = fs.readFileSync(req.file.path, 'utf-8')
    }

    fs.unlinkSync(req.file.path)

    // Truncate to 50k chars
    content = content.slice(0, 50000)

    const knowledge = await prisma.knowledge.create({
      data: { botId, filename, content }
    })
    res.json(knowledge)
  } catch (e) {
    res.status(500).json({ error: 'Ошибка загрузки файла' })
  }
})

// Get knowledge for bot
router.get('/bot/:botId', auth, async (req, res) => {
  const bot = await prisma.bot.findFirst({ where: { id: req.params.botId, userId: req.user.id } })
  if (!bot) return res.status(404).json({ error: 'Бот не найден' })

  const knowledge = await prisma.knowledge.findMany({
    where: { botId: req.params.botId },
    select: { id: true, filename: true, createdAt: true }
  })
  res.json(knowledge)
})

// Delete knowledge
router.delete('/:id', auth, async (req, res) => {
  const item = await prisma.knowledge.findUnique({
    where: { id: req.params.id },
    include: { bot: true }
  })
  if (!item || item.bot.userId !== req.user.id)
    return res.status(404).json({ error: 'Не найдено' })

  await prisma.knowledge.delete({ where: { id: req.params.id } })
  res.json({ success: true })
})

module.exports = router
