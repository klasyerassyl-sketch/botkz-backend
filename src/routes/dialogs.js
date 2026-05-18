const express = require('express')
const { PrismaClient } = require('@prisma/client')
const auth = require('../middleware/auth')

const router = express.Router()
const prisma = new PrismaClient()

// Get dialogs for a bot
router.get('/bot/:botId', auth, async (req, res) => {
  const bot = await prisma.bot.findFirst({ where: { id: req.params.botId, userId: req.user.id } })
  if (!bot) return res.status(404).json({ error: 'Бот не найден' })

  const dialogs = await prisma.dialog.findMany({
    where: { botId: req.params.botId },
    include: {
      channel: true,
      messages: { orderBy: { createdAt: 'desc' }, take: 1 }
    },
    orderBy: { updatedAt: 'desc' }
  })
  res.json(dialogs)
})

// Get messages for a dialog
router.get('/:dialogId/messages', auth, async (req, res) => {
  const dialog = await prisma.dialog.findUnique({
    where: { id: req.params.dialogId },
    include: { bot: true }
  })
  if (!dialog || dialog.bot.userId !== req.user.id)
    return res.status(404).json({ error: 'Диалог не найден' })

  const messages = await prisma.message.findMany({
    where: { dialogId: req.params.dialogId },
    orderBy: { createdAt: 'asc' }
  })
  res.json(messages)
})

// Send manual message
router.post('/:dialogId/send', auth, async (req, res) => {
  const { text } = req.body
  const dialog = await prisma.dialog.findUnique({
    where: { id: req.params.dialogId },
    include: { bot: true, channel: true }
  })
  if (!dialog || dialog.bot.userId !== req.user.id)
    return res.status(404).json({ error: 'Диалог не найден' })

  const message = await prisma.message.create({
    data: { dialogId: req.params.dialogId, text, role: 'MANAGER' }
  })
  res.json(message)
})

module.exports = router
