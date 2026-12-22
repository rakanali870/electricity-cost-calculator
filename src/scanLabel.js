// Shrinks a photo in the browser, then asks our own server to read the power label.

const MAX_BASE64_CHARS = 950_000 // keeps the whole request under 1 MB
const MAX_SIDE = 1600 // plenty for small print

async function loadImage(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error("That file couldn't be opened as a photo. Please try a JPG or PNG.")
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function compressPhoto(file) {
  const img = await loadImage(file)
  let side = MAX_SIDE
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff' // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const base64 = canvas.toDataURL('image/jpeg', 0.82).split(',')[1]
    if (base64 && base64.length <= MAX_BASE64_CHARS) return base64
    side *= 0.75
  }
  throw new Error("That photo couldn't be made small enough. Please try another one.")
}

// Resolves to { name, volts, amps, watts, note }; throws an Error with a friendly message.
export async function scanLabel(file, signal) {
  const image = await compressPhoto(file)
  let res
  try {
    res = await fetch('/api/scan-label', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, mimeType: 'image/jpeg' }),
      signal,
    })
  } catch {
    throw new Error("Couldn't reach the label scanner. Check your connection and try again.")
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) {
    throw new Error(data?.error ?? "Label scanning isn't available right now. You can still type the numbers in.")
  }
  return data
}
