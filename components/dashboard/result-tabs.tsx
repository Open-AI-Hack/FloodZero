import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

interface ResultTab {
  id: string;
  label: string;
  content: ReactNode;
}

export function ResultTabs({ tabs }: { tabs: [ResultTab, ...ResultTab[]] }) {
  const instanceId = useId();
  const tabList = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(tabs[0].id);
  const activeId = tabs.some(({ id }) => id === selected) ? selected : tabs[0].id;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIndex = nextTabIndex(event.key, index, tabs.length);
    if (nextIndex === undefined) return;

    event.preventDefault();
    setSelected(tabs[nextIndex].id);
    tabList.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  return (
    <div className="result-tabs">
      <div className="result-tab-list" role="tablist" aria-label="Planning results" ref={tabList}>
        {tabs.map(({ id, label }, index) => (
          <button
            key={id}
            id={`${instanceId}-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={activeId === id}
            aria-controls={`${instanceId}-panel-${id}`}
            tabIndex={activeId === id ? 0 : -1}
            onClick={() => setSelected(id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {label}
          </button>
        ))}
      </div>
      {tabs.map(({ id, content }) => (
        <div
          className="result-tab-panel"
          key={id}
          id={`${instanceId}-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`${instanceId}-tab-${id}`}
          tabIndex={activeId === id ? 0 : -1}
          hidden={activeId !== id}
        >
          {content}
        </div>
      ))}
    </div>
  );
}

export function nextTabIndex(key: string, index: number, count: number): number | undefined {
  switch (key) {
    case "ArrowLeft": return (index - 1 + count) % count;
    case "ArrowRight": return (index + 1) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return undefined;
  }
}
