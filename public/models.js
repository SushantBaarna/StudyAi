export const providers = {
  openai: { name: 'OpenAI', models: {
    'gpt-4.1-mini': 'GPT-4.1 mini', 'gpt-5.4-mini': 'GPT-5.4 mini',
    'gpt-5-mini': 'GPT-5 mini', 'gpt-4.1': 'GPT-4.1'
  }},
  gemini: { name: 'Gemini', models: {
    'gemini-3.1-flash-lite': 'Gemini 3.1 Flash-Lite',
    'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
    'gemini-3.8-flash': 'Gemini 3.8 Flash',
    'gemini-3.1-pro-preview': 'Gemini 3.1 Pro (preview)'
  }}
}
