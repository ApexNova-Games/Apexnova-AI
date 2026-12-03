import React from 'react';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Counts case-insensitive literal occurrences of `query` inside `text`.
 */
export function countKeywordMatches(text: string, query: string): number {
  const trimmed = query.trim();
  if (!trimmed || !text) return 0;
  const regex = new RegExp(escapeRegExp(trimmed), 'gi');
  let count = 0;
  while (regex.exec(text) !== null) {
    count += 1;
    if (count > 500) break;
  }
  return count;
}

/**
 * Splits a plain string into React nodes wrapping matches in safe `<mark>` elements.
 * Never uses dangerouslySetInnerHTML.
 */
export function highlightTextNode(
  text: string,
  query: string,
  isActiveMessage = false
): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed || !text) return text;
  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) return text;

  const markClass = isActiveMessage
    ? 'rounded px-0.5 bg-amber-300 text-slate-950 ring-1 ring-amber-500/80 dark:bg-amber-400 dark:text-slate-950 font-medium'
    : 'rounded px-0.5 bg-amber-200/85 text-slate-950 dark:bg-amber-400/35 dark:text-amber-100';

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className={markClass}>
        {part}
      </mark>
    ) : (
      part
    )
  );
}

/**
 * Recursively highlights matching keywords inside React children without mutating
 * code blocks, SVGs, or interactive buttons.
 */
export function highlightReactChildren(
  children: React.ReactNode,
  query: string,
  isActiveMessage = false
): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return children;

  return React.Children.map(children, (child) => {
    if (typeof child === 'string') {
      return highlightTextNode(child, trimmed, isActiveMessage);
    }
    if (typeof child === 'number') {
      return highlightTextNode(String(child), trimmed, isActiveMessage);
    }
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) {
      return child;
    }
    if (
      typeof child.type === 'string' &&
      (child.type === 'pre' || child.type === 'svg' || child.type === 'button' || child.type === 'mark')
    ) {
      return child;
    }
    if (child.props && child.props.children !== undefined) {
      return React.cloneElement(child, {
        ...child.props,
        children: highlightReactChildren(child.props.children, trimmed, isActiveMessage),
      });
    }
    return child;
  });
}
