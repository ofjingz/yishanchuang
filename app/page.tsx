'use client';

import { useEffect, useState } from 'react';

export default function Home() {
  const [experienceUrl, setExperienceUrl] = useState('/window/index.html');

  useEffect(() => {
    const suffix = `${window.location.search}${window.location.hash}`;
    if (suffix) setExperienceUrl(`/window/index.html${suffix}`);
  }, []);

  return (
    <main className="experience-shell">
      <iframe
        className="experience-frame"
        src={experienceUrl}
        title="一扇窗互动体验"
        allow="autoplay; fullscreen"
      />
    </main>
  );
}
