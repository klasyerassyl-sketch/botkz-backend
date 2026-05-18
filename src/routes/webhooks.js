const express = require('express')
const { PrismaClient } = require('@prisma/client')
const { getAIResponse } = require('../services/ai')
const axios = require('axios')

const router = express.Router()
const prisma = new PrismaClient()

// Helper: save message and emit via socket
async function processMessage(botId, channelId, clientId, clientName, text, io) {
  // Find or create dialog
  let dialog = await prisma.dialog.findFirst({
    where: { botId, channelId, clientId }
  })
  if (!dialog) {
    dialog = await prisma.dialog.create({
      data: { botId, channelId, clientId, clientName }
    })
  }

  // Save client message
  await prisma.message.create({
    data: { dialogId: dialog.id, text, role: 'CLIENT' }
  })

  // Get AI response
  const aiText = await getAIResponse(botId, dialog.id, text)
  if (!aiText) return null

  // Save bot message
  await prisma.message.create({
    data: { dialogId: dialog.id, text: aiText, role: 'BOT' }
  })

  // Update dialog
  await prisma.dialog.update({
    where: { id: dialog.id },
    data: { isAiClosed: true, updatedAt: new Date() }
  })

  // Emit to dashboard via socket
  if (io) {
    io.to(botId).emit('new_message', {
      dialogId: dialog.id, clientId, clientName, text, aiText
    })
  }

  return { dialog, aiText }
}

// TELEGRAM WEBHOOK
router.post('/telegram/:channelId', async (req, res) => {
  res.sendStatus(200)
  try {
    const { channelId } = req.params
    const { message } = req.body
    if (!message?.text) return

    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: { bot: true }
    })
    if (!channel || !channel.isActive) return

    const clientId = String(message.from.id)
    const clientName = [message.from.first_name, message.from.last_name].filter(Boolean).join(' ')

    const result = await processMessage(
      channel.botId, channelId, clientId, clientName, message.text, req.app.get('io')
    )
    if (!result) return

    // Send reply via Telegram
    await axios.post(`https://api.telegram.org/bot${channel.token}/sendMessage`, {
      chat_id: message.chat.id,
      text: result.aiText
    })
  } catch (e) {
    console.error('Telegram webhook error:', e.message)
  }
})

// WHATSAPP WEBHOOK (Meta Cloud API)
router.get('/whatsapp/:channelId', (req, res) => {
  const mode = req.query['hub.mode']
  const token = req.query['hub.verify_token']
  const challenge = req.query['hub.challenge']
  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(challenge)
  } else {
    res.sendStatus(403)
  }
})

router.post('/whatsapp/:channelId', async (req, res) => {
  res.sendStatus(200)
  try {
    const { channelId } = req.params
    const entry = req.body?.entry?.[0]
    const changes = entry?.changes?.[0]
    const message = changes?.value?.messages?.[0]
    if (!message || message.type !== 'text') return

    const channel = await prisma.channel.findUnique({
      where: { id: channelId }
    })
    if (!channel || !channel.isActive) return

    const clientId = message.from
    const contacts = changes?.value?.contacts?.[0]
    const clientName = contacts?.profile?.name || clientId
    const text = message.text.body

    const result = await processMessage(
      channel.botId, channelId, clientId, clientName, text, req.app.get('io')
    )
    if (!result) return

    // Send WhatsApp reply
    const meta = channel.meta
    await axios.post(
      `https://graph.facebook.com/v19.0/${meta.phoneNumberId}/messages`,
      {
        messaging_product: 'whatsapp',
        to: clientId,
        type: 'text',
        text: { body: result.aiText }
      },
      { headers: { Authorization: `Bearer ${channel.token}` } }
    )
  } catch (e) {
    console.error('WhatsApp webhook error:', e.message)
  }
})

module.exports = router
