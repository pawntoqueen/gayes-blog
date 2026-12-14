import type { NextApiRequest, NextApiResponse } from "next"

export const config = {
  api: {
    responseLimit: false,
  },
}

const UPSTREAM_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
}

const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504])
const RETRY_DELAYS_MS = [300, 800]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const isAllowedNotionImageUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl)
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "www.notion.so" &&
      parsed.pathname.startsWith("/image/")
    )
  } catch {
    return false
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method Not Allowed" })
  }

  const rawUrl = Array.isArray(req.query.url) ? req.query.url[0] : req.query.url
  if (!rawUrl || !isAllowedNotionImageUrl(rawUrl)) {
    return res.status(400).json({ error: "Invalid image URL" })
  }

  let upstreamResponse: Response | null = null

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const response = await fetch(rawUrl, { headers: UPSTREAM_HEADERS })
      const contentType = response.headers.get("content-type") || ""

      if (response.ok && contentType.startsWith("image/")) {
        upstreamResponse = response
        break
      }

      if (
        !TRANSIENT_STATUSES.has(response.status) ||
        attempt === RETRY_DELAYS_MS.length
      ) {
        return res.status(502).json({ error: "Upstream image error" })
      }
    } catch {
      if (attempt === RETRY_DELAYS_MS.length) {
        return res.status(502).json({ error: "Upstream image fetch failed" })
      }
    }

    await sleep(RETRY_DELAYS_MS[attempt])
  }

  if (!upstreamResponse) {
    return res.status(502).json({ error: "Upstream image unavailable" })
  }

  const contentType =
    upstreamResponse.headers.get("content-type") || "application/octet-stream"
  const buffer = Buffer.from(await upstreamResponse.arrayBuffer())

  res.setHeader("Content-Type", contentType)
  res.setHeader(
    "Cache-Control",
    "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800"
  )
  return res.status(200).send(buffer)
}
