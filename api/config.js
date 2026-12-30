import { api } from '../src/api.js'

export async function GET(request) {
  return api(request, process.env, true)
}
