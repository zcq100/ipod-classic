export function Header({source}) {
  return <header className="bar">
    <a className="brand" href="./"><span className="mark" aria-hidden="true">◉</span> POCKET<span className="brand-secondary">STEREO</span></a>
    <div className="header-actions">
      <span className="source-status" role="status" data-state={source.state} title={source.label}>
        <span className="dot" aria-hidden="true" /><span className="visually-hidden">{source.label}</span>
      </span>
      <a className="github-link" href="https://github.com/zcq100/ipod-classic" target="_blank" rel="noopener noreferrer" aria-label="打开 GitHub 仓库（新标签页）">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1C5.923 1 1 5.923 1 12c0 4.867 3.149 8.979 7.521 10.436.55.096.756-.233.756-.522 0-.262-.013-1.128-.013-2.049-2.764.509-3.479-.673-3.699-1.292-.124-.316-.66-1.293-1.128-1.554-.385-.207-.935-.715-.014-.729.866-.014 1.485.797 1.691 1.128.99 1.663 2.571 1.196 3.204.907.096-.715.385-1.196.701-1.471-2.448-.275-5.005-1.224-5.005-5.431 0-1.196.426-2.186 1.128-2.956-.11-.275-.495-1.402.11-2.915 0 0 .921-.289 3.025 1.128a10.2 10.2 0 0 1 2.75-.371c.935 0 1.87.124 2.75.371 2.104-1.43 3.025-1.128 3.025-1.128.605 1.513.22 2.64.11 2.915.701.77 1.128 1.746 1.128 2.956 0 4.221-2.571 5.156-5.019 5.431.399.344.743 1.004.743 2.035 0 1.471-.014 2.654-.014 3.025 0 .289.206.632.756.522C19.851 20.979 23 16.854 23 12c0-6.077-4.923-11-11-11Z"/></svg>
    </a>
    </div>
  </header>;
}
