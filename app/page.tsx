import { LandingNav } from '@/components/landing/landing-nav'
import { Hero } from '@/components/landing/hero'
import { Features } from '@/components/landing/features'
import { CopilotSection } from '@/components/landing/copilot-section'
import { Faq, FinalCta, Footer, Workflow } from '@/components/landing/workflow-faq'

export default function HomePage() {
  return (
    <>
      <LandingNav />
      <main>
        <Hero />
        <Features />
        <CopilotSection />
        <Workflow />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
