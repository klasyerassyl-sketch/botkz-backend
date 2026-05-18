const express = require('express')
const { PrismaClient } = require('@prisma/client')
const TelegramBot = require('node-telegram-bot-api')
const auth = require('../middleware/auth')

const router = express.Router()
const prisma = new PrismaClient()

// Connect Telegram channel
router.post('/telegram', auth, async (req, res) => {
  try {
    const { botId, token } = req.body
    const bot = await prisma.bot.findFirst({ where: { id: botId, userId: req.user.id } })
    if (!bot) return res.status(404).json({ error: 'Бот не найден' })

    // Verify token
    const tgBot = new TelegramBot(token)
    const info = await tgBot.getMe()

    // Create channel
    const channel = await prisma.channel.create({
      data: { type: 'TELEGRAM', token, botId, meta: { username: info.username } }
    })

    // Set webhook
    const webhookUrl = `${process.env.BASE_URL}/webhook/telegram/${channel.id}`
    await tgBot.setWebHook(webhookUrl)

    res.json({ channel, botUsername: info.username })
  } catch (e) {
    res.status(400).json({ error: 'Неверный токен Telegram бота' })
  }
})

// Connect WhatsApp channel
router.post('/whatsapp', auth, async (req, res) => {
  try {
    const { botId, accessToken, phoneNumberId } = req.body
    const bot = await prisma.bot.findFirst({ where: { id: botId, userId: req.user.id } })
    if (!bot) return res.status(404).json({ error: 'Бот не найден' })

    const channel = await prisma.channel.create({
      data: {
        type: 'WHATSAPP',
        token: accessToken,
        botId,
        meta: { phoneNumberId }
      }
    })

    const webhookUrl = `${process.env.BASE_URL}/webhook/whatsapp/${channel.id}`
    res.json({ channel, webhookUrl, verifyToken: process.env.WHATSAPP_VERIFY_TOKEN })
  } catch (e) {
    res.status(400).json({ error: 'Ошибка подключения WhatsApp' })
  }
})

// Toggle channel
router.put('/:channelId/toggle', auth, async (req, res) => {
  const channel = await prisma.channel.findUnique({
    where: { id: req.params.channelId },
    include: { bot: true }
  })
  if (!channel || channel.bot.userId !== req.user.id)
    return res.status(404).json({ error: 'Канал не найден' })

  const updated = await prisma.channel.update({
    where: { id: req.params.channelId },
    data: { isActive: !channel.isActive }
  })
  res.json(updated)
})

// Delete channel
router.delete('/:channelId', auth, async (req, res) => {
  const channel = await prisma.channel.findUnique({
    where: { id: req.params.channelId },
    include: { bot: true }
  })
  if (!channel || channel.bot.userId !== req.user.id)
    return res.status(404).json({ error: 'Канал не найден' })

  await prisma.channel.delete({ where: { id: req.params.channelId } })
  res.json({ success: true })
})

module.exports = router
