import { api } from '../src/api.js'

export async function POST(request) {
  return api(request, process.env, true)
}
