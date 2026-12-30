import { api } from '../src/api.js'

export const maxDuration = 90

export async function POST(request) {
  return api(request, process.env, true)
}
