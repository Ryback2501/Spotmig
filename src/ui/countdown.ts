const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3600

function twoDigits(count: number): string {
  return String(count).padStart(2, '0')
}

export function countdownText(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR)
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
  const seconds = twoDigits(totalSeconds % SECONDS_PER_MINUTE)
  return hours === 0 ? `${minutes}:${seconds}` : `${hours}:${twoDigits(minutes)}:${seconds}`
}
