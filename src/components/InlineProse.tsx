export function InlineProse({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g)
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
          <code
            key={i}
            className="border border-[var(--paper-rule)] bg-[var(--paper-raised)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--paper-ink)]"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        ),
      )}
    </>
  )
}
