import { useEffect, useRef, useState } from "react";
import "./AuthOnboarding.css";

const guide = {
  ru: {
    back: "Назад", skip: "Пропустить", next: "Далее", finish: "К регистрации", progress: "Шаги обучения",
    steps: [
      { title: "Знакомство с Soundy", description: "Найди трек или включи «Мою волну». Любимое сохрани в медиатеку.", items: [] },
      { title: "Поиск музыки", description: "Введи название трека, альбома или имя артиста. Источники для поиска можно выбрать в настройках.", items: ["Что включить?", "Треки", "Артисты", "Альбомы"] },
      { title: "Моя волна", description: "Включи «Мою волну» на главной. Выбирай настроение и отмечай любимые треки, чтобы музыка лучше подходила тебе.", items: ["Любое", "Бодрое", "Спокойное"] },
      { title: "Твоя медиатека", description: "Сохраняй треки и собирай плейлисты. Войди в тот же аккаунт на другом устройстве, чтобы открыть свою коллекцию.", items: ["Любимые треки", "Плейлисты", "История"] },
    ],
  },
  en: {
    back: "Back", skip: "Skip", next: "Next", finish: "Continue to sign-up", progress: "Guide steps",
    steps: [
      { title: "Meet Soundy", description: "Find a track or start My Wave. Save your favorites to your library.", items: [] },
      { title: "Find music", description: "Enter a track title, album name or artist. Choose your search sources in Settings.", items: ["What should we play?", "Tracks", "Artists", "Albums"] },
      { title: "My Wave", description: "Start My Wave on the home screen. Choose a mood and like tracks to hear more of what you enjoy.", items: ["Any", "Upbeat", "Calm"] },
      { title: "Your library", description: "Save tracks and make playlists. Sign in with the same account on another device to open your collection.", items: ["Liked tracks", "Playlists", "History"] },
    ],
  },
};

const icons = {
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.1 15.1 4.9 4.9" /></>,
  wave: <path d="M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4" />,
  library: <path d="M4 8a2 2 0 0 1 2-2h3l2 2h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />,
  heart: <path d="M12 19.5 5.3 13a4.3 4.3 0 0 1 6.1-6.1l.6.6.6-.6a4.3 4.3 0 0 1 6.1 6.1Z" />,
  history: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  back: <path d="m11 6-6 6 6 6m-6-6h14" />,
};

function GuideIcon({ name }: { name: keyof typeof icons }) {
  return <svg className="auth-guide-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}

function GuideRows({ items, glyphs }: { items: string[]; glyphs: Array<keyof typeof icons> }) {
  return <ul className="auth-guide-rows">
    {items.map((item, index) => <li key={item}><GuideIcon name={glyphs[index]} />{item}</li>)}
  </ul>;
}

export function AuthOnboarding({ lang, onDone, onBack, logoTargetRef }: {
  lang: keyof typeof guide;
  onDone: () => void;
  onBack: () => void;
  logoTargetRef: (target: HTMLDivElement | null) => void;
}) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<"next" | "back">("next");
  const titleRef = useRef<HTMLHeadingElement>(null);
  const copy = guide[lang];
  const { title, description, items } = copy.steps[step];
  const last = step === copy.steps.length - 1;
  const stepIcons = ["search", "wave", "library"] as const;

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [step]);

  function goTo(next: number) {
    setDirection(next > step ? "next" : "back");
    setStep(next);
  }

  return (
    <section className="auth-guide">
      <div className="auth-guide-top">
        <button type="button" className="auth-guide-back" aria-label={copy.back} onClick={() => step === 0 ? onBack() : goTo(step - 1)}>
          <GuideIcon name="back" />
        </button>
        <button type="button" className="auth-guide-skip" onClick={onDone}>{copy.skip}</button>
      </div>
      <nav className="auth-guide-progress" aria-label={copy.progress}>
        {copy.steps.map((item, index) => <button key={item.title} type="button" aria-label={item.title}
          aria-current={index === step ? "step" : undefined} onClick={() => goTo(index)}>
          <span>{item.title}</span>
        </button>)}
      </nav>
      <div className="auth-guide-stage" key={step} data-direction={direction} data-intro={step === 0 ? "" : undefined}>
        <div className="auth-guide-copy">
          {step > 0 && <div className="auth-guide-icon"><GuideIcon name={stepIcons[step - 1]} /></div>}
          <h1 id="auth-title" ref={titleRef} tabIndex={-1}>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="auth-guide-demo" aria-hidden="true">
          {step === 0 && <div className="auth-guide-brand" ref={logoTargetRef} />}
          {step === 1 && <div className="auth-guide-search">
            <div className="auth-guide-search-bar"><GuideIcon name="search" />{items[0]}</div>
            <div className="auth-guide-chips">{items.slice(1).map(item => <span key={item}>{item}</span>)}</div>
          </div>}
          {step === 2 && <div className="auth-guide-wave">
            <div className="auth-guide-bars">{Array.from({ length: 11 }, (_, i) => <i key={i} style={{ animationDelay: `${i * -85}ms` }} />)}</div>
            <div className="auth-guide-chips">{items.map(item => <span key={item}>{item}</span>)}</div>
          </div>}
          {step === 3 && <GuideRows items={items} glyphs={["heart", "library", "history"]} />}
        </div>
      </div>
      <footer className="auth-guide-footer">
        <button className="auth-submit auth-guide-next" type="button" onClick={() => last ? onDone() : goTo(step + 1)}>
          {last ? copy.finish : copy.next}
        </button>
      </footer>
    </section>
  );
}
