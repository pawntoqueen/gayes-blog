import { NotionAPI } from "notion-client"
import { ExtendedRecordMap } from "notion-types"

const RECORD_MAP_TABLES = [
  "block",
  "collection",
  "collection_view",
  "notion_user",
] as const

/**
 * Unwraps Notion's nested `{ spaceId, value: { role, value } }` entries
 * into `{ role, value }` expected by react-notion-x and notion-utils.
 */
const normalizeRecordMap = (
  recordMap: ExtendedRecordMap
): ExtendedRecordMap => {
  for (const table of RECORD_MAP_TABLES) {
    const map = recordMap?.[table] as Record<string, any> | undefined
    if (!map) continue

    for (const key of Object.keys(map)) {
      const entry = map[key]
      if (
        entry?.value &&
        typeof entry.value === "object" &&
        !("id" in entry.value) &&
        ("value" in entry.value || "role" in entry.value)
      ) {
        map[key] = entry.value
      }
    }
  }

  return recordMap
}

export const getRecordMap = async (pageId: string) => {
  const api = new NotionAPI()
  const fetchOptions = {
    gotOptions: {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "accept-language": "en-US,en;q=0.9",
        "notion-client-version": "23.13.0.11",
      },
    },
  }
  const recordMap = await api.getPage(pageId, fetchOptions)
  return normalizeRecordMap(recordMap)
}
