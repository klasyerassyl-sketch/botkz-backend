const Anthropic = require('@anthropic-ai/sdk')
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

async function getAIResponse(botId, dialogId, userMessage) {
  // Get bot config
  const bot = await prisma.bot.findUnique({
    where: { id: botId },
    include: { knowledge: true }
  })
  if (!bot || !bot.isActive) return null

  // Get conversation history (last 20 messages)
  const history = await prisma.message.findMany({
    where: { dialogId },
    orderBy: { createdAt: 'asc' },
    take: 20
  })

  // Build knowledge base context
  const knowledgeText = bot.knowledge.map(k => k.content).join('\n\n')

  // Build system prompt
  const systemPrompt = `${bot.prompt || 'Ты полезный AI ассистент для бизнеса.'}

${knowledgeText ? `\n\nБаза знаний:\n${knowledgeText}` : ''}

Правила:
- Отвечай кратко и по делу
- Если не знаешь ответа — скажи об этом честно
- Не придумывай информацию которой нет в базе знаний
- Будь вежливым и профессиональным`

  // Build messages array
  const messages = history.map(m => ({
    role: m.role === 'CLIENT' ? 'user' : 'assistant',
    content: m.text
  }))
  messages.push({ role: 'user', content: userMessage })

  // Call Claude API
  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 500,
    system: systemPrompt,
    messages
  })

  return response.content[0].text
}

module.exports = { getAIResponse }
