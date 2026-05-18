require('dotenv').config()
const express = require('express')
const cors = require('cors')
const { createServer } = require('http')
const { Server } = require('socket.io')

const authRoutes = require('./routes/auth')
const botRoutes = require('./routes/bots')
const dialogRoutes = require('./routes/dialogs')
const channelRoutes = require('./routes/channels')
const webhookRoutes = require('./routes/webhooks')
const knowledgeRoutes = require('./routes/knowledge')

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: { origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }
})

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Make io available in routes
app.set('io', io)

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/bots', botRoutes)
app.use('/api/dialogs', dialogRoutes)
app.use('/api/channels', channelRoutes)
app.use('/api/knowledge', knowledgeRoutes)
app.use('/webhook', webhookRoutes)

// Socket.io
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id)
  socket.on('join', (botId) => socket.join(botId))
  socket.on('disconnect', () => console.log('Client disconnected'))
})

app.get('/health', (req, res) => res.json({ status: 'ok', version: '1.0.0' }))

const PORT = process.env.PORT || 4000
httpServer.listen(PORT, () => console.log(`Bot.kz backend running on port ${PORT}`))
