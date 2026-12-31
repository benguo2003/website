import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import StarField from './StarField';
import { SIX_ENABLED } from './six/enabled';

// the page behind the hidden 6; only downloaded once someone starts finding it
const loadAnniversary = () => import('./six/Anniversary');
const Anniversary = lazy(loadAnniversary);
const SIX_HASH = '#six';
const atSix = () => SIX_ENABLED && window.location.hash === SIX_HASH;

function Content() {
    const [sixOpen, setSixOpen] = useState(atSix);
    const [sixMounted, setSixMounted] = useState(sixOpen);   // stays up while it fades out
    const [sixCovers, setSixCovers] = useState(false);       // fully faded in
    const [sixStage, setSixStage] = useState(false);
    const pushedRef = useRef(false);
    const coverHoverRef = useRef(false);

    // the address bar decides whether the page is open, so Back works
    useEffect(() => {
        const sync = () => setSixOpen(atSix());
        window.addEventListener('popstate', sync);
        window.addEventListener('hashchange', sync);
        return () => {
            window.removeEventListener('popstate', sync);
            window.removeEventListener('hashchange', sync);
        };
    }, []);

    useEffect(() => {
        if (sixOpen) setSixMounted(true);
        else setSixCovers(false);
    }, [sixOpen]);

    const preloadSix = useCallback(() => {
        loadAnniversary().then((m) => m.preload()).catch(() => {});
    }, []);

    const openSix = useCallback(() => {
        // sandboxed previews refuse history changes; the page still opens, just without Back support
        try {
            window.history.pushState(null, '', SIX_HASH);
            pushedRef.current = true;
        } catch (e) {
            pushedRef.current = false;
        }
        setSixOpen(true);
    }, []);

    const closeSix = useCallback(() => {
        if (pushedRef.current) {
            pushedRef.current = false;
            window.history.back();
        } else {
            try {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
            } catch (e) { /* sandboxed: the address never changed */ }
            setSixOpen(false);
        }
    }, []);

    return (
        <div className={`site${sixStage ? ' six-stage' : ''}`}>
            <StarField
                paused={sixCovers}
                coverHover={coverHoverRef}
                onSixNear={preloadSix}
                onSixStage={setSixStage}
                onSixEnter={openSix}
            />

            {sixMounted && (
                <Suspense fallback={null}>
                    <Anniversary
                        open={sixOpen}
                        hoverRef={coverHoverRef}
                        onShown={() => setSixCovers(true)}
                        onHidden={() => setSixMounted(false)}
                        onClose={closeSix}
                    />
                </Suspense>
            )}

            <main className="main" inert={sixOpen ? '' : undefined}>
                {/* Hero */}
                <section className="hero">
                    <p className="hero-greeting">Hey, I'm</p>
                    <h1 className="hero-name">Ben Guo</h1>
                    <p className="hero-title">Software Engineer at <a href="https://www.fulgentgenetics.com/" target="_blank" rel="noopener noreferrer" className="inline-link">Fulgent Genetics</a></p>
                    <p className="hero-bio">
                        Currently building a comprehensive image annotation web application designed for clinical pathologists. Feel free to reach out - I'd love to connect!
                    </p>

                    {/* Contact pill */}
                    <a href="mailto:junbinbenguo@gmail.com" className="email-pill">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="4" width="20" height="16" rx="2"/>
                            <path d="M22 7l-10 6L2 7"/>
                        </svg>
                        junbinbenguo@gmail.com
                    </a>
                </section>

                {/* Links */}
                <section className="links">
                    <a href="https://www.github.com/benguo2003" target="_blank" rel="noopener noreferrer" className="link-card">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/>
                        </svg>
                        <span className="link-label">GitHub</span>
                        <svg className="link-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M7 17L17 7"/>
                            <path d="M7 7h10v10"/>
                        </svg>
                    </a>

                    <a href="https://www.linkedin.com/in/benguo2003/" target="_blank" rel="noopener noreferrer" className="link-card">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
                        </svg>
                        <span className="link-label">LinkedIn</span>
                        <svg className="link-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M7 17L17 7"/>
                            <path d="M7 7h10v10"/>
                        </svg>
                    </a>

                    <a href={`${process.env.PUBLIC_URL}/Ben_Guo_Resume.pdf`} target="_blank" rel="noopener noreferrer" className="link-card">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/>
                            <line x1="16" y1="13" x2="8" y2="13"/>
                            <line x1="16" y1="17" x2="8" y2="17"/>
                            <polyline points="10 9 9 9 8 9"/>
                        </svg>
                        <span className="link-label">Resume</span>
                        <svg className="link-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M7 17L17 7"/>
                            <path d="M7 7h10v10"/>
                        </svg>
                    </a>
                </section>

            </main>
        </div>
    );
}

export default Content;
