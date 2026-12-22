function jpeg(drawable, width, height) {
  const scale = Math.min(1, 1800 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d', {alpha:false})
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(drawable, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      canvas.width = canvas.height = 0
      if (!blob || blob.size > 4 * 1024 * 1024) return reject(new Error('Could not compress this image. Try a smaller photo.'))
      resolve(blob)
    }, 'image/jpeg', 0.86)
  })
}
export function freezeFrame(video) {
  if (!video.videoWidth || video.readyState < 2) return null
  // Copy before returning to the event loop, so the next shot is independent.
  // Keep JPEG encoding asynchronous even when all network slots are occupied.
  return jpeg(video, video.videoWidth, video.videoHeight).catch(() => null)
}
async function prepare(file) {
  if (file.size > 36 * 1024 * 1024) throw new Error('File too large. Try a smaller photo.')
  const img = new Image()
  const url = URL.createObjectURL(file)
  try {
    img.src = url
    await img.decode()
    return await jpeg(img, img.naturalWidth, img.naturalHeight)
  } catch {
    throw new Error('Image unreadable. Choose a JPEG or PNG, or retake it.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function sendPhoto(input, options, key, signal) {
  const photo = input.file ? await prepare(input.file) : await input.jpeg
  if (!photo) throw new Error('Image unavailable. Please retake the photo.')
  const params = new URLSearchParams(options)
  const response = await fetch('/api/solve?' + params, {
    method:'POST', headers:{'Content-Type':'image/jpeg','X-SnapSolve':'capture', ...(key && {'X-Session-Key':key})},
    body:photo, signal, redirect:'error', cache:'no-store', mode:'same-origin'
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.questions?.length) throw new Error(data?.error || 'Check your connection and sign in again.')
  return data
}
