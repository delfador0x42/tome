// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  integrations: [
    starlight({
      title: 'Dojo',
      description: 'Zero to master. Systems, security, performance — understand the machine.',
      disable404Route: false,
      customCss: ['./src/styles/theme.css'],
      expressiveCode: {
        themes: ['github-dark'],
        styleOverrides: {
          borderRadius: '0.5rem',
          codeFontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          codeFontSize: '0.875rem',
        },
      },
      head: [
        {
          tag: 'link',
          attrs: {
            rel: 'preconnect',
            href: 'https://fonts.googleapis.com',
          },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'preconnect',
            href: 'https://fonts.gstatic.com',
            crossorigin: '',
          },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'stylesheet',
            href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap',
          },
        },
      ],
      // ─── THE PATH: zero to paragon in minimum time ───
      // Each section's prerequisites are satisfied by every section above it.
      // Within each section, pages are ordered by dependency.
      sidebar: [
        {
          label: 'Start Here',
          items: [
            { label: 'Welcome', slug: 'welcome' },
          ],
        },
        // ── Phase 1: What is a computer? ──
        {
          label: 'I. The Machine',
          items: [
            { label: 'From Transistors to Programs', slug: 'foundations/hardware' },
            { label: 'Memory Layout of a Program', slug: 'foundations/memory-layout' },
            { label: 'The Cache Hierarchy', slug: 'performance/cache-hierarchy' },
          ],
        },
        // ── Phase 2: Talk to the machine ──
        {
          label: 'II. C Programming',
          items: [
            { label: 'Fundamentals', slug: 'c/fundamentals' },
            { label: 'Pointers and Memory', slug: 'c/pointers-and-memory' },
            { label: 'Functions and Program Flow', slug: 'c/functions-and-flow' },
            { label: 'The Compilation Pipeline', slug: 'c/compilation' },
          ],
        },
        // ── Phase 3: Who manages the machine ──
        {
          label: 'III. Operating Systems',
          items: [
            { label: 'OS Concepts', slug: 'os/overview' },
            { label: 'Virtual Memory', slug: 'systems/memory' },
            { label: 'Processes', slug: 'systems/processes' },
            { label: 'Concurrency', slug: 'systems/concurrency' },
            { label: 'Unix Systems Programming', slug: 'systems/unix-programming' },
          ],
        },
        // ── Phase 4: How machines talk ──
        {
          label: 'IV. Networking',
          items: [
            { label: 'How the Internet Works', slug: 'networking/how-it-works' },
            { label: 'Protocols in Depth', slug: 'networking/protocols' },
            { label: 'End to End: google.com', slug: 'networking/google' },
          ],
        },
        // ── Phase 5: Think about problems ──
        {
          label: 'V. Data Structures & Algorithms',
          items: [
            { label: 'Data Structures', slug: 'algorithms/data-structures' },
            { label: 'Algorithms and Traversal', slug: 'algorithms/traversal' },
          ],
        },
        // ── Phase 6: How things break ──
        {
          label: 'VI. Security',
          items: [
            { label: 'x86-64 Assembly', slug: 'security/assembly' },
            { label: 'Stack Buffer Overflow', slug: 'security/stack-overflow' },
            { label: 'Shellcode', slug: 'security/shellcode' },
            { label: 'Binary Protections', slug: 'security/binary-protections' },
            { label: 'Reverse Engineering', slug: 'security/reverse-engineering' },
            { label: 'Use After Free', slug: 'security/use-after-free' },
            { label: 'Secure Coding', slug: 'security/secure-coding' },
            { label: 'Exploit Development', slug: 'security/exploit-development' },
            { label: 'Advanced Exploitation', slug: 'security/advanced-exploitation' },
            { label: 'Cryptography', slug: 'security/cryptography' },
          ],
        },
        // ── Phase 7: Build real systems ──
        {
          label: 'VII. Python & Engineering',
          items: [
            { label: 'Python Fundamentals', slug: 'python/fundamentals' },
            { label: 'Engineering Practices', slug: 'engineering/practices' },
            { label: 'Testing and Validation', slug: 'craft/testing' },
            { label: 'Project Management', slug: 'engineering/project-management' },
          ],
        },
        // ── Phase 8: Run systems at scale ──
        {
          label: 'VIII. Infrastructure',
          items: [
            { label: 'Systems and Virtualization', slug: 'infrastructure/systems' },
            { label: 'Databases', slug: 'infrastructure/databases' },
            { label: 'Cloud and Distributed Systems', slug: 'infrastructure/cloud' },
          ],
        },
        // ── Phase 9: Close to the metal ──
        {
          label: 'IX. Embedded Systems',
          items: [
            { label: 'Components and Peripherals', slug: 'embedded/components' },
            { label: 'Firmware and Boot Process', slug: 'embedded/firmware' },
            { label: 'RTOS and FPGA', slug: 'embedded/rtos' },
          ],
        },
        // ── Phase 10: Make machines learn ──
        {
          label: 'X. Data Science & ML',
          items: [
            { label: 'Statistical Foundations', slug: 'data-science/foundations' },
            { label: 'Machine Learning', slug: 'data-science/learning' },
            { label: 'Deep Learning and NLP', slug: 'data-science/deep-learning-and-nlp' },
          ],
        },
        // ── Appendices ──
        {
          label: 'Appendix: Craft',
          items: [
            { label: 'How to Learn', slug: 'craft/learning' },
            { label: 'Regular Expressions', slug: 'craft/regex' },
            { label: 'Serialization', slug: 'craft/serialization' },
          ],
        },
        {
          label: 'Appendix: Philosophy',
          items: [
            { label: 'The Path to Wizardry', slug: 'the-way/path' },
            { label: 'Parables of Wudan', slug: 'the-way/parables' },
            { label: 'The Warrior\'s Way', slug: 'the-way/warrior' },
            { label: 'Principles of Mastery', slug: 'the-way/principles' },
            { label: 'Forged in Adversity', slug: 'the-way/adversity' },
          ],
        },
      ],
    }),
  ],

  vite: {
    plugins: [tailwindcss()],
  },
});
