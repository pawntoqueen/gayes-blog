import { useQuery } from "@tanstack/react-query"
import mermaid from "mermaid"
import { useEffect, useRef } from "react"
import { queryKey } from "src/constants/queryKey"

/**
 *  Wait for mermaid blocks to appear in the DOM and mermaid.render to be ready.
 *  Resolves cleanly with [] when a post contains no mermaid blocks.
 */
const waitForMermaid = (
  isCancelled: () => boolean,
  registerTimer: (timer: ReturnType<typeof setTimeout>) => void,
  interval = 100,
  timeout = 5000
) => {
  return new Promise<Element[]>((resolve, reject) => {
    const startTime = Date.now()

    const checkMerMaidCode = () => {
      if (isCancelled()) {
        resolve([])
        return
      }
      const elements = Array.from(
        document.getElementsByClassName("language-mermaid")
      )
      if (mermaid.render !== undefined && elements.length > 0) {
        resolve(elements)
      } else if (Date.now() - startTime >= timeout) {
        if (elements.length === 0) {
          resolve([])
        } else {
          reject(new Error(`mermaid is not defined within the timeout period.`))
        }
      } else {
        registerTimer(setTimeout(checkMerMaidCode, interval))
      }
    }
    checkMerMaidCode()
  })
}

const useMermaidEffect = () => {
  const memoMermaidRef = useRef<Map<number, string>>(new Map())

  const { data, isFetched } = useQuery({
    queryKey: queryKey.scheme(),
    enabled: false,
  })

  useEffect(() => {
    if (!isFetched || typeof document === "undefined") return

    let cancelled = false
    let timerId: ReturnType<typeof setTimeout> | undefined

    mermaid.initialize({
      startOnLoad: true,
      theme: (data as "dark" | "light") === "dark" ? "dark" : "default",
    })

    waitForMermaid(
      () => cancelled,
      (timer) => {
        timerId = timer
      }
    )
      .then(async (elements) => {
        if (cancelled || elements.length === 0) return

        const promises = elements
          .filter((element) => element.tagName === "PRE")
          .map(async (element, i) => {
            const cachedSource = memoMermaidRef.current.get(i)
            if (cachedSource !== undefined) {
              const svg = await mermaid
                .render("mermaid" + i, cachedSource)
                .then((res) => res.svg)
              if (cancelled) return
              element.animate(
                [
                  { easing: "ease-in", opacity: 0 },
                  { easing: "ease-out", opacity: 1 },
                ],
                { duration: 300, fill: "both" }
              )
              element.innerHTML = svg
              return
            }
            const source = element.textContent ?? ""
            const svg = await mermaid
              .render("mermaid" + i, source)
              .then((res) => res.svg)
            if (cancelled) return
            memoMermaidRef.current.set(i, source)
            element.innerHTML = svg
          })
        await Promise.all(promises)
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn(error)
        }
      })

    return () => {
      cancelled = true
      if (timerId !== undefined) {
        clearTimeout(timerId)
      }
    }
  }, [data, isFetched])

  return
}

export default useMermaidEffect
