import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUpRight,
  Atom,
  ChevronDown,
  Download,
  Github,
  Linkedin,
  Mail,
  Menu,
  X,
} from 'lucide-react'
import { education, experience, profile, projects, skillGroups } from './content'
import type { PortfolioProject } from './content'
import DataExperience from './DataExperience'

const navigation = [
  ['About', '#about'],
  ['Experience', '#experience'],
  ['Education', '#education'],
  ['Projects', '#projects'],
  ['Skills', '#skills'],
  ['Data Experience', '#data-experience'],
  ['Contact', '#contact'],
]

function FloatingJourney() {
  const [active, setActive] = useState(false)
  const [current, setCurrent] = useState('About')
  const [visited, setVisited] = useState<string[]>(['About'])
  const [depth, setDepth] = useState(0)

  useEffect(() => {
    const sections = [
      ['home', 'Home'],
      ['about', 'About'],
      ['experience', 'Experience'],
      ['education', 'Education'],
      ['projects', 'Projects'],
      ['skills', 'Skills'],
      ['data-experience', 'Data Experience'],
      ['contact', 'Contact'],
    ] as const

    const updateJourney = () => {
      const triggerLine = window.innerHeight * 0.55
      const about = document.getElementById('about')?.getBoundingClientRect()
      const dataExperience = document.getElementById('data-experience')?.getBoundingClientRect()
      const inFloatingRange = Boolean(
        about &&
        about.top < triggerLine &&
        dataExperience &&
        dataExperience.top > triggerLine,
      )
      setActive(inFloatingRange)

      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      setDepth(scrollable > 0 ? Math.round(Math.min(100, Math.max(0, window.scrollY / scrollable * 100))) : 100)

      let nearestId = 'about'
      let nearestDistance = Number.POSITIVE_INFINITY
      sections.forEach(([id]) => {
        const element = document.getElementById(id)
        if (!element) return
        const distance = Math.abs(element.getBoundingClientRect().top - triggerLine)
        if (distance < nearestDistance) {
          nearestDistance = distance
          nearestId = id
        }
      })
      const nearestName = sections.find(([id]) => id === nearestId)?.[1] ?? 'About'
      setCurrent(nearestName)
      setVisited((previous) => previous.includes(nearestName) ? previous : [...previous, nearestName])
    }

    updateJourney()
    window.addEventListener('scroll', updateJourney, { passive: true })
    window.addEventListener('resize', updateJourney)
    return () => {
      window.removeEventListener('scroll', updateJourney)
      window.removeEventListener('resize', updateJourney)
    }
  }, [])

  if (!active) return null

  return (
    <aside className="floating-journey" aria-label="Live section journey">
      <div className="floating-journey-heading">
        <span>YOUR JOURNEY</span>
        <strong>{visited.length} sections reached</strong>
      </div>
      <div className="floating-journey-track">
        {[
          ['About', '01'],
          ['Experience', '02'],
          ['Education', '03'],
          ['Projects', '04'],
          ['Skills', '05'],
        ].map(([name, number]) => (
          <span
            className={`floating-journey-step ${visited.includes(name) ? 'is-reached' : ''} ${current === name ? 'is-current' : ''}`}
            key={name}
            title={name}
          >
            {number}
          </span>
        ))}
      </div>
      <div className="floating-journey-progress"><span style={{ width: `${depth}%` }} /></div>
    </aside>
  )
}

function renderHighlightedText(text: string, highlights: string[] = []) {
  if (!highlights.length) return text

  const escapedHighlights = [...highlights].sort((a, b) => b.length - a.length).map((highlight) =>
    highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  )
  return text.split(new RegExp(`(${escapedHighlights.join('|')})`, 'g')).map((part, index) =>
    highlights.includes(part) ? <strong key={index}>{part}</strong> : part,
  )
}

function ProjectDetails({ project }: { project: PortfolioProject }) {
  return (
    <>
      <div className="project-core-details">
        <div className="detail-block"><h4>Overview</h4><p>{project.context}</p></div>
        <div className="detail-block"><h4>Engineering challenge</h4><p>{project.problem}</p></div>
        {project.researchQuestion && <div className="detail-block"><h4>Research question</h4><p>{project.researchQuestion}</p></div>}
        <div className="detail-block"><h4>Approach</h4><p>{project.approach}</p></div>
        <div className="detail-block"><h4>Technical areas</h4><ul className="tag-list">{project.tools.map((tool) => <li key={tool}>{tool}</li>)}</ul></div>
        <div className="detail-block"><h4>Findings</h4><p>{project.findings}</p></div>
        <div className="detail-block"><h4>Takeaway</h4><p>{project.learning}</p></div>
      </div>
      {project.detailSections?.map((section, sectionIndex) => (
        <section className="project-detail-section" key={`${sectionIndex}-${section.heading}`}>
          <h4>{section.heading}</h4>
          {section.paragraphs?.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
          {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
          {section.subsections?.map((subsection, subsectionIndex) => (
            <div className="detail-subsection" key={`${subsectionIndex}-${subsection.heading}`}>
              <h5>{subsection.heading}</h5>
              {subsection.paragraphs?.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
              {subsection.bullets && <ul>{subsection.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
            </div>
          ))}
        </section>
      ))}
    </>
  )
}

function CursorFollower() {
  useEffect(() => {
    if (
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) return

    const root = document.documentElement
    const updateHoverState = (target: EventTarget | null) => {
      const isInteractive = target instanceof Element && Boolean(target.closest('a, button, summary, [role="button"]'))
      root.classList.toggle('cursor-hover', isInteractive)
    }
    const handlePointerMove = (event: PointerEvent) => {
      root.style.setProperty('--cursor-x', `${event.clientX}px`)
      root.style.setProperty('--cursor-y', `${event.clientY}px`)
      root.classList.add('has-custom-cursor')
      updateHoverState(event.target)
    }
    const handlePointerOut = (event: PointerEvent) => {
      if (!event.relatedTarget) {
        root.classList.remove('has-custom-cursor', 'cursor-hover')
        return
      }
      updateHoverState(event.relatedTarget)
    }

    document.addEventListener('pointermove', handlePointerMove)
    document.addEventListener('pointerout', handlePointerOut)
    return () => {
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerout', handlePointerOut)
      root.classList.remove('has-custom-cursor', 'cursor-hover')
      root.style.removeProperty('--cursor-x')
      root.style.removeProperty('--cursor-y')
    }
  }, [])

  return <div className="cursor-follower" aria-hidden="true"><span className="cursor-ring" /><span className="cursor-dot" /></div>
}

function ProjectDiagram({ type }: { type: string }) {
  if (type === 'transport') {
    return (
      <svg className="diagram-svg transport-svg" viewBox="0 0 520 246" role="img" aria-label="Transit routes and access points represented as a network">
        <path className="transit-route" d="M56 185 142 131 231 153 319 82 456 103" />
        <path className="transit-route transit-route-secondary" d="M93 58 142 131 204 208 319 82 398 42 456 103" />
        <circle className="transit-stop" cx="56" cy="185" r="7" />
        <circle className="transit-stop" cx="142" cy="131" r="9" />
        <circle className="transit-stop transit-stop-highlight" cx="231" cy="153" r="11" />
        <circle className="transit-stop" cx="319" cy="82" r="9" />
        <circle className="transit-stop" cx="456" cy="103" r="7" />
        <circle className="transit-stop" cx="93" cy="58" r="6" />
        <circle className="transit-stop" cx="204" cy="208" r="6" />
        <circle className="transit-stop" cx="398" cy="42" r="6" />
        <text className="diagram-kicker" x="28" y="228">ROUTES / ACCESS / INSIGHT</text>
      </svg>
    )
  }
  if (type === 'pipeline') {
    return (
      <svg className="diagram-svg pipeline-svg" viewBox="0 0 520 246" role="img" aria-label="Path from literature data through feature preparation to model exploration">
        <path className="diagram-path" d="M44 124 H475" />
        <circle className="diagram-orbit" cx="260" cy="124" r="71" />
        <circle className="diagram-orbit orbit-inner" cx="260" cy="124" r="45" />
        <circle className="particle particle-a" cx="260" cy="53" r="8" />
        <circle className="particle particle-b" cx="321" cy="159" r="8" />
        <circle className="particle particle-c" cx="199" cy="159" r="8" />
        <rect className="diagram-node" x="12" y="91" width="104" height="66" rx="4" />
        <rect className="diagram-node" x="208" y="91" width="104" height="66" rx="4" />
        <rect className="diagram-node" x="404" y="91" width="104" height="66" rx="4" />
        <text className="diagram-label" x="64" y="117" textAnchor="middle">LITERATURE</text>
        <text className="diagram-sub" x="64" y="139" textAnchor="middle">Mendeley data</text>
        <text className="diagram-label" x="260" y="111" textAnchor="middle">FEATURES</text>
        <text className="diagram-sub" x="260" y="132" textAnchor="middle">EE · size · LC</text>
        <text className="diagram-sub" x="260" y="147" textAnchor="middle">LA/GA ratio</text>
        <text className="diagram-label" x="456" y="117" textAnchor="middle">MODELS</text>
        <text className="diagram-sub" x="456" y="139" textAnchor="middle">exploration</text>
      </svg>
    )
  }
  if (type === 'neural-scaffold') {
    return (
      <svg className="diagram-svg neural-scaffold-svg" viewBox="0 0 520 246" role="img" aria-label="Concept illustration of neural axons extending through a porous biomaterial scaffold">
        <text className="diagram-kicker" x="28" y="31">SCAFFOLD / NEURAL REPAIR</text>
        <path className="scaffold-rail" d="M76 70 H444 M76 176 H444" />
        <path className="scaffold-strut" d="M96 70 136 176 M176 70 216 176 M256 70 296 176 M336 70 376 176 M416 70 444 145" />
        <path className="scaffold-strut scaffold-strut-alt" d="M96 176 136 70 M176 176 216 70 M256 176 296 70 M336 176 376 70 M416 176 444 101" />
        <path className="axon-path" d="M34 126 C74 126 78 108 113 116 S158 139 194 123 246 108 275 126 328 143 365 120 414 110 486 125" />
        <path className="axon-branch" d="M194 123 C210 104 219 96 232 91 M275 126 C290 146 302 151 317 156 M365 120 C378 98 389 91 404 86" />
        <circle className="neuron-body" cx="55" cy="126" r="13" />
        <circle className="neuron-core" cx="55" cy="126" r="4" />
        <circle className="axon-node" cx="194" cy="123" r="5" />
        <circle className="axon-node" cx="275" cy="126" r="5" />
        <circle className="axon-node" cx="365" cy="120" r="5" />
        <text className="diagram-label" x="260" y="205" textAnchor="middle">POROUS BIOMATERIAL GUIDANCE</text>
      </svg>
    )
  }
  if (type === 'biochemical') {
    return (
      <svg className="diagram-svg biochemical-svg" viewBox="0 0 520 246" role="img" aria-label="Concept illustration of a proposed arterial line with a side-channel biochemical sensor chamber">
        <defs>
          <linearGradient id="arterial-flow" x1="0" x2="1">
            <stop offset="0" stopColor="#d78472" stopOpacity=".18" />
            <stop offset="1" stopColor="#bc7168" stopOpacity=".28" />
          </linearGradient>
        </defs>
        <text className="diagram-kicker" x="28" y="31">CONCEPT / CONTINUOUS MONITORING</text>
        <rect className="arterial-channel" x="22" y="128" width="476" height="62" rx="31" />
        <path className="arterial-centerline" d="M43 159 H476" />
        <path className="arterial-arrow" d="M92 159 H147 M139 151 L147 159 L139 167" />
        <path className="sensor-channel" d="M176 134 V91 H235 M386 91 H427 V134" />
        <rect className="sensor-chamber" x="235" y="49" width="151" height="84" rx="10" />
        <path className="chamber-flow" d="M251 91 H370" />
        <rect className="sensor-element" x="303" y="67" width="17" height="48" rx="8" />
        <circle className="sensor-node" cx="311.5" cy="91" r="6" />
        <circle className="analyte-dot analyte-glucose" cx="267" cy="91" r="4" />
        <circle className="analyte-dot analyte-lactate" cx="349" cy="91" r="4" />
        <text className="diagram-label" x="310" y="43" textAnchor="middle">SIDE-CHANNEL SENSOR</text>
        <text className="diagram-sub" x="310" y="119" textAnchor="middle">antifouling interface</text>
        <text className="diagram-label" x="260" y="158" textAnchor="middle">ARTERIAL LINE</text>
        <text className="diagram-sub" x="260" y="177" textAnchor="middle">proposed flow path</text>
        <circle className="analyte-dot analyte-glucose" cx="165" cy="218" r="4" />
        <text className="diagram-sub" x="175" y="222">glucose</text>
        <circle className="analyte-dot analyte-lactate" cx="270" cy="218" r="4" />
        <text className="diagram-sub" x="280" y="222">lactate</text>
        <circle className="analyte-dot analyte-electrolyte" cx="369" cy="218" r="4" />
        <text className="diagram-sub" x="379" y="222">electrolytes</text>
      </svg>
    )
  }
  if (type === 'optics') {
    return (
      <svg className="diagram-svg" viewBox="0 0 520 246" role="img" aria-label="980 nanometer excitation and upconversion emission">
        <path className="light-beam" d="M58 122 H219" />
        <path className="light-beam beam-reflected" d="M301 122 H461" />
        <path className="lens-shape" d="M219 59 C262 75 279 93 279 122 C279 151 262 169 219 185 C236 151 236 93 219 59Z" />
        <path className="lens-shape lens-edge" d="M301 59 C258 75 241 93 241 122 C241 151 258 169 301 185 C284 151 284 93 301 59Z" />
        <circle className="particle particle-a" cx="256" cy="93" r="5" />
        <circle className="particle particle-b" cx="268" cy="124" r="5" />
        <circle className="particle particle-c" cx="253" cy="151" r="5" />
        <text className="diagram-label" x="78" y="103">980 nm</text>
        <text className="diagram-sub" x="78" y="151">excitation</text>
        <text className="diagram-label" x="401" y="103">EMISSION</text>
        <text className="diagram-sub" x="401" y="151">upconversion</text>
      </svg>
    )
  }
  if (type === 'microfluidic') {
    return (
      <svg className="diagram-svg" viewBox="0 0 520 246" role="img" aria-label="Microfluidic channel geometry">
        <path className="channel-outline" d="M32 67 H186 Q222 67 222 103 V143 Q222 179 258 179 H488" />
        <path className="channel-outline channel-secondary" d="M32 179 H138 Q174 179 174 143 V103 Q174 67 210 67 H488" />
        <path className="flow-line" d="M42 123 H159 Q198 123 198 162 Q198 199 238 199 H474" />
        <circle className="flow-dot dot-one" cx="91" cy="123" r="5" />
        <circle className="flow-dot dot-two" cx="198" cy="141" r="5" />
        <circle className="flow-dot dot-three" cx="312" cy="199" r="5" />
        <text className="diagram-label" x="38" y="47">INLET</text>
        <text className="diagram-label" x="433" y="47">OUTLET</text>
      </svg>
    )
  }
  return (
    <svg className="diagram-svg" viewBox="0 0 520 246" role="img" aria-label="Layered material structure">
      <path className="material-layer layer-one" d="M88 76 L255 36 L431 77 L260 120 Z" />
      <path className="material-layer layer-two" d="M88 111 L255 71 L431 112 L260 155 Z" />
      <path className="material-layer layer-three" d="M88 147 L255 107 L431 148 L260 191 Z" />
      <circle className="material-dot" cx="182" cy="78" r="6" />
      <circle className="material-dot" cx="303" cy="123" r="6" />
      <circle className="material-dot" cx="348" cy="153" r="6" />
    </svg>
  )
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeProject, setActiveProject] = useState<string | null>(null)
  const [city, region] = profile.location.split(', ')

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const revealItems = document.querySelectorAll<HTMLElement>(
      '.section-index, .section-heading, .about-portrait, .about-content, .experience-item, .education-card, .project-item, .skill-group, .data-experience-heading, .visitor-data-panel, .pulse-card, .daily-insight, .contact-grid > *',
    )
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        currentObserver.unobserve(entry.target)
      })
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' })

    revealItems.forEach((item, index) => {
      item.classList.add('scroll-reveal')
      item.style.setProperty('--reveal-delay', `${(index % 3) * 120}ms`)
      observer.observe(item)
    })

    return () => observer.disconnect()
  }, [])

  const closeMenu = () => setMenuOpen(false)

  return (
    <>
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label={`${profile.name}, home`} onClick={closeMenu}>
          <span className="wordmark-icon"><Atom size={18} strokeWidth={1.6} /></span>
          <span>{profile.name}</span>
        </a>
        <button className="mobile-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
          {navigation.map(([label, href]) => (
            <a href={href} key={label} onClick={closeMenu}>{label}</a>
          ))}
          {profile.resumePath && (
            <a className="resume-link" href={profile.resumePath} download><Download size={14} /> Resume</a>
          )}
        </nav>
      </header>

      <main>
        <section className="hero" id="home" aria-labelledby="hero-title">
          <video
            className="hero-background-video"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            tabIndex={-1}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget
              video.playbackRate = 0.8
              if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) video.pause()
            }}
          >
            <source src="/herovid.mp4" type="video/mp4" />
          </video>
          <div className="hero-shade" aria-hidden="true" />
          <div className="hero-copy">
            <p className="hero-eyebrow"><span className="status-dot" /> PORTFOLIO <span className="hero-divider">/</span> {profile.location.toUpperCase()}</p>
            <p className="hero-greeting">Hello, I’m</p>
            <h1 id="hero-title">{profile.name}</h1>
            <p className="hero-focus">Data Science <span>|</span> Data Analytics <span>|</span> Data Engineering</p>
            <p className="hero-intro">{profile.introduction}</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#projects">Explore my work <ArrowDown size={16} /></a>
              <a className="button button-text" href="#about">About me <ArrowUpRight size={16} /></a>
            </div>
            <div className="hero-status"><span>ENGINEERING FOUNDATIONS</span><span className="hero-status-line" /><span>DATA-DRIVEN SOLUTIONS</span></div>
          </div>
          <a className="scroll-cue" href="#about"><span>SCROLL TO EXPLORE</span><ArrowDown size={14} /></a>
        </section>

        <section className="about section-wrap" id="about" aria-labelledby="about-title">
          <div className="section-index"><span>01</span><span>ABOUT</span></div>
          <div className="about-layout">
            <figure className="about-portrait">
              <img src={profile.heroImage} alt={profile.heroImageAlt} loading="lazy" />
              <figcaption><span>TORONTO, ON</span><span>ENGINEERING → DATA</span></figcaption>
            </figure>
            <div className="about-content">
              <p className="eyebrow">ENGINEERING ROOTS, DATA-FOCUSED FUTURE</p>
              <h2 id="about-title">A technical foundation for <em>better decisions.</em></h2>
              <p className="about-copy">{profile.about}</p>
              <div className="about-facts">
                <div><span className="fact-mark">01</span><span>Nanotechnology<br />Engineering</span></div>
                <div><span className="fact-mark">02</span><span>Evidence-led<br />problem-solving</span></div>
                <div><span className="fact-mark">03</span><span>Data-driven<br />solutions</span></div>
              </div>
            </div>
          </div>
        </section>

        <section className="experience section-wrap" id="experience" aria-labelledby="experience-title">
          <div className="section-index"><span>02</span><span>EXPERIENCE</span></div>
          <div className="section-main">
            <div className="section-heading">
              <div><p className="eyebrow">WORK, APPLIED</p><h2 id="experience-title">Experience</h2></div>
              <p className="section-note">Across data, engineering, operations, and B2B technology.</p>
            </div>
            <div className="experience-list">
              {experience.map((item, index) => (
                <article className="experience-item" key={item.organization}>
                  <div className="experience-marker"><span>{String(index + 1).padStart(2, '0')}</span></div>
                  <div className="experience-role">
                    <details className="experience-details">
                      <summary className="role-heading">
                        <div>
                          <h3>{item.organization}</h3>
                          <p>{item.title}</p>
                          <p className="role-location">{item.location}</p>
                        </div>
                        <time>{item.dates}</time>
                      </summary>
                      <div className="experience-content">
                        <ul className="role-description">
                          {item.bullets.map((bullet) => (
                            <li key={bullet}>{renderHighlightedText(bullet, item.highlights)}</li>
                          ))}
                        </ul>
                        <ul className="tag-list" aria-label="Tools and focus areas">{item.tools.map((tool) => <li key={tool}>{tool}</li>)}</ul>
                      </div>
                    </details>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="education section-wrap" id="education" aria-labelledby="education-title">
          <div className="section-index"><span>03</span><span>EDUCATION</span></div>
          <div className="education-card">
            <div>
              <p className="eyebrow">EDUCATION</p>
              <h2 id="education-title">{education.institution}</h2>
              <p>{education.degree}</p>
            </div>
            <div className="education-meta"><span>{education.location}</span><time>{education.date}</time></div>
          </div>
        </section>

        <section className="projects section-wrap" id="projects" aria-labelledby="projects-title">
          <div className="section-index"><span>04</span><span>ACADEMIC WORK</span></div>
          <div className="section-main">
            <div className="section-heading projects-heading">
              <div><p className="eyebrow">SELECTED UNIVERSITY &amp; TEAM WORK</p><h2 id="projects-title">Academic &amp; Engineering Projects</h2></div>
              <p className="section-note">Applied engineering research and data-led problem-solving.</p>
            </div>
            <div className="project-list">
              {projects.map((project) => {
                const isOpen = activeProject === project.number
                return (
                  <article className={`project-item ${isOpen ? 'project-open' : ''}`} key={project.number}>
                    <div className="project-art"><ProjectDiagram type={project.type} /><span className="art-label">{project.visualLabel}</span></div>
                    <div className="project-content">
                      <div className="project-meta"><span>{project.category}</span></div>
                      <h3>{project.title}</h3>
                      <p className="project-summary">{project.summary}</p>
                      <button className="detail-toggle" type="button" aria-expanded={isOpen} aria-controls={`project-detail-${project.number}`} onClick={() => setActiveProject(isOpen ? null : project.number)}>
                        {isOpen ? 'Close project details' : 'Explore project'} <ChevronDown size={15} />
                      </button>
                    </div>
                    {isOpen && (
                      <div className="project-detail" id={`project-detail-${project.number}`}>
                        <ProjectDetails project={project} />
                      </div>
                    )}
                    <span className="project-number">{project.number}</span>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        <section className="skills section-wrap" id="skills" aria-labelledby="skills-title">
          <div className="section-index"><span>05</span><span>CAPABILITIES</span></div>
          <div className="section-main">
            <div className="section-heading">
              <div><p className="eyebrow">TOOLS &amp; METHODS</p><h2 id="skills-title">Technical skills</h2></div>
              <p className="section-note">A working toolkit across computation, lab, and operations.</p>
            </div>
            <div className="skills-grid">
              {skillGroups.map((group, index) => (
                <section className="skill-group" key={group.title} aria-labelledby={`skill-group-${index}`}>
                  <div className="skill-group-head"><span>0{index + 1}</span><h3 id={`skill-group-${index}`}>{group.title}</h3></div>
                  <ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul>
                </section>
              ))}
            </div>
          </div>
        </section>

        <DataExperience />

        <section className="contact" id="contact" aria-labelledby="contact-title">
          <div className="contact-grid">
            <div className="contact-kicker"><span>07 / CONTACT</span><span>OPEN TO WHAT'S NEXT</span></div>
            <div className="contact-main">
              <p className="eyebrow">LET'S CONNECT</p>
              <h2 id="contact-title">Good work starts<br />with a <em>good question.</em></h2>
              <p className="contact-copy">I welcome conversations about data science, analytics, data engineering, and technology opportunities.</p>
              <div className="contact-links">
                {profile.email && <a href={`mailto:${profile.email}`}><Mail size={17} />{profile.email}<ArrowUpRight size={15} /></a>}
                {profile.linkedin && <a href={profile.linkedin} target="_blank" rel="noreferrer"><Linkedin size={17} />LinkedIn<ArrowUpRight size={15} /></a>}
                {profile.github && <a href={profile.github} target="_blank" rel="noreferrer"><Github size={17} />GitHub<ArrowUpRight size={15} /></a>}
              </div>
            </div>
            <div className="contact-coordinate">{city.toUpperCase()}<br />{region.toUpperCase()}, CANADA<br /><span>{profile.coordinates}</span></div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#home"><span className="wordmark-icon"><Atom size={17} strokeWidth={1.6} /></span><span>{profile.name}</span></a>
        <p>{profile.tagline}</p>
        <nav aria-label="Footer navigation">{navigation.map(([label, href]) => <a href={href} key={label}>{label}</a>)}</nav>
        <span className="copyright">© {new Date().getFullYear()} {profile.name}</span>
      </footer>
      <FloatingJourney />
      <CursorFollower />
    </>
  )
}

export default App