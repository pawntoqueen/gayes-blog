import { NextApiRequest, NextApiResponse } from "next"
import { filterPosts } from "src/libs/utils/notion"
import { getPosts } from "../../apis"

// for all path revalidate, https://<your-site.com>/api/revalidate?secret=<token>
// for specific path revalidate, https://<your-site.com>/api/revalidate?secret=<token>&path=<path>
// example, https://<your-site.com>/api/revalidate?secret=<token>&path=/about
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const expectedToken = process.env.TOKEN_FOR_REVALIDATE
  const { secret, path } = req.query
  if (!expectedToken || secret !== expectedToken) {
    return res.status(401).json({ message: "Invalid token" })
  }

  try {
    if (path && typeof path === "string") {
      const normalizedPath = path.startsWith("/") ? path : `/${path}`
      await res.revalidate(normalizedPath)
      return res.json({ revalidated: true, paths: [normalizedPath] })
    }

    const posts = filterPosts(await getPosts(), {
      acceptStatus: ["Public", "PublicOnDetail"],
      acceptType: ["Paper", "Post", "Page"],
    })
    const paths = ["/", ...posts.map((row) => `/${row.slug}`)]
    const results = await Promise.allSettled(
      paths.map((targetPath) => res.revalidate(targetPath))
    )
    const failed = paths.filter((_, idx) => results[idx].status === "rejected")

    return res.json({
      revalidated: failed.length === 0,
      revalidatedCount: paths.length - failed.length,
      failed,
    })
  } catch (err) {
    return res.status(500).send("Error revalidating")
  }
}
