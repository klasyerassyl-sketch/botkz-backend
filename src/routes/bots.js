const express = require('express')
const { PrismaClient } = require('@prisma/client')
const auth = require('../middleware/auth')

const router = express.Router()
const prisma = new PrismaClient()

// Get all bots
router.get('/', auth, async (req, res) => {
  const bots = await prisma.bot.findMany({
    where: { userId: req.user.id },
    include: {
      channels: true,
      _count: { select: { dialogs: true, knowledge: true } }
    }
  })
  res.json(bots)
})

// Get one bot
router.get('/:id', auth, async (req, res) => {
  const bot = await prisma.bot.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: { channels: true, knowledge: true }
  })
  if (!bot) return res.status(404).json({ error: 'Бот не найден' })
  res.json(bot)
})

// Create bot
router.post('/', auth, async (req, res) => {
  const { name, description, prompt } = req.body
  if (!name) return res.status(400).json({ error: 'Название обязательно' })

  // Check plan limits
  const count = await prisma.bot.count({ where: { userId: req.user.id } })
  const limits = { START: 1, BUSINESS: 3, AGENCY: 999 }
  if (count >= limits[req.user.plan])
    return res.status(403).json({ error: 'Достигнут лимит ботов для вашего тарифа' })

  const bot = await prisma.bot.create({
    data: { name, description, prompt: prompt || '', userId: req.user.id }
  })
  res.json(bot)
})

// Update bot
router.put('/:id', auth, async (req, res) => {
  const { name, description, prompt, isActive } = req.body
  const bot = await prisma.bot.findFirst({ where: { id: req.params.id, userId: req.user.id } })
  if (!bot) return res.status(404).json({ error: 'Бот не найден' })

  const updated = await prisma.bot.update({
    where: { id: req.params.id },
    data: { name, description, prompt, isActive }
  })
  res.json(updated)
})

// Delete bot
router.delete('/:id', auth, async (req, res) => {
  const bot = await prisma.bot.findFirst({ where: { id: req.params.id, userId: req.user.id } })
  if (!bot) return res.status(404).json({ error: 'Бот не найден' })
  await prisma.bot.delete({ where: { id: req.params.id } })
  res.json({ success: true })
})

// Bot stats
router.get('/:id/stats', auth, async (req, res) => {
  const bot = await prisma.bot.findFirst({ where: { id: req.params.id, userId: req.user.id } })
  if (!bot) return res.status(404).json({ error: 'Бот не найден' })

  const totalDialogs = await prisma.dialog.count({ where: { botId: req.params.id } })
  const aiClosed = await prisma.dialog.count({ where: { botId: req.params.id, isAiClosed: true } })
  const totalMessages = await prisma.message.count({ where: { dialog: { botId: req.params.id } } })

  res.json({
    totalDialogs,
    aiClosed,
    aiClosedPercent: totalDialogs ? Math.round((aiClosed / totalDialogs) * 100) : 0,
    totalMessages
  })
})

module.exports = router
