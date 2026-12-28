'use client'

import { useEffect } from 'react'
import aboutCard from '~/assets/img/about/about-card.svg'
import VideoCameraOutlined from '~/assets/img/about/about-cp.svg'
import aboutHx from '~/assets/img/about/about-hx.png'
import aboutIconProject from '~/assets/img/about/about-icon-project.svg'
import EditOutlined from '~/assets/img/about/about-jb.svg'
import aboutProcess from '~/assets/img/about/about-porcess.svg'
import aboutXb from '~/assets/img/about/about-xb.svg'
import AppstoreOutlined from '~/assets/img/about/about-zc.svg'
import { useAuthPublicConfig } from '~/composables/useAuthPublicConfig'
import { assetUrl } from '~/utils/assetUrl'
import './AboutPanel.css'

/** 原约 5.5MB SVG 已栅格化为 webp 并外置 static */
const aboutBanner = '/media/about/about-banner.webp'

const capabilityTags = [
  { label: 'AI rendering', top: '43%', left: '49%', transform: 'translate(-50%, -50%)' },
  { label: 'Smart scripts', top: '30%', left: '22%', transform: 'translate(-50%, -50%)' },
  { label: 'Work management', top: '76%', left: '7%', transform: 'translate(0, -50%)' },
  { label: 'Assets and storyboards', top: '44%', left: '82%', transform: 'translate(-50%, -50%)' },
  { label: 'Audio-video sync', top: '75%', left: '54%', transform: 'translate(-50%, -50%)' },
  { label: 'Always improving', top: '80%', left: '89%', transform: 'translate(-100%, -50%)' }
]

const workflowSteps = [
  {
    title: 'Create a project',
    description: 'Choose film or series\nSet aspect ratio, script type and model strategy',
    icon: aboutIconProject
  },
  {
    title: 'Write the script',
    description: 'Write or import your story\nas the basis for assets and storyboards',
    icon: EditOutlined
  },
  {
    title: 'Build assets',
    description: 'Extract and refine scenes, characters and props\nGenerate reference sheets and setting material',
    icon: AppstoreOutlined
  },
  {
    title: 'Storyboard and render',
    description: 'Generate storyboard scripts and frames\nProduce, preview and export the video',
    icon: VideoCameraOutlined
  }
]

export default function AboutPanel() {
  const { serviceEmail, contactPhone, exchangeImageUrl, loadPublicConfig } = useAuthPublicConfig()
  const currentYear = new Date().getFullYear()

  /** tel: 链接去掉常见分隔符，保留数字与 + */
  const contactPhoneTelHref = contactPhone.replace(/[^\d+]/g, '')

  useEffect(() => {
    void loadPublicConfig()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="home-new-sub-page about-page">
      <div className="about-page__inner">
        {/* 顶部 Banner + 平台介绍 + 使命 */}
        <section className="about-page__hero">
          <img className="about-page__hero-bg" src={aboutBanner} alt="" aria-hidden="true" />
          <div className="about-page__hero-content">
            <p className="about-page__intro">AID Comic Drama Workshop helps creators and teams</p>
            <p className="about-page__intro">with the full chain from scriptwriting, asset preparation and storyboarding to video generation, audio-video sync and final output.</p>
            <p className="about-page__intro">Multi-model collaboration and a visual workflow lower the bar for video production and get ideas made faster.</p>
            <div className="about-page__mission">
              <h2 className="about-page__mission-label">Our mission</h2>
              <p className="about-page__mission-quote">"Make professional video creation simple, efficient and collaborative."</p>
            </div>
          </div>
        </section>

        {/* 核心能力 */}
        <section
          className="about-page__section about-page__capabilities"
          style={{ backgroundImage: `url("${assetUrl(aboutHx)}")` }}
        >
          <div className="about-page__section-content">
            <h2 className="about-page__section-title">Core capabilities</h2>
            <div className="about-page__cap-tags" aria-label="Core capability list">
              {capabilityTags.map((tag) => (
                <span
                  key={tag.label}
                  className="about-page__cap-tag"
                  style={{ top: tag.top, left: tag.left, transform: tag.transform }}
                >
                  <img className="about-page__cap-tag-icon" src={assetUrl(aboutXb)} alt="" aria-hidden="true" />
                  {tag.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 创作流程 */}
        <section className="about-page__section about-page__flow">
          <img className="about-page__section-bg" src={assetUrl(aboutProcess)} alt="" aria-hidden="true" />
          <div className="about-page__section-content">
            <h2 className="about-page__section-title">Creation workflow</h2>
            <div className="about-page__flow-grid">
              {workflowSteps.map((step) => (
                <article key={step.title} className="about-page__flow-item">
                  <div className="about-page__flow-stack">
                    <img className="about-page__flow-icon" src={assetUrl(step.icon)} alt={step.title} />
                    <div className="about-page__flow-card">
                      <img className="about-page__flow-card-bg" src={assetUrl(aboutCard)} alt="" aria-hidden="true" />
                      <h3 className="about-page__flow-title">{step.title}</h3>
                      <p className="about-page__flow-desc">{step.description}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 联系我们：服务邮箱 / 商务合作电话 / 二维码来自 POST /auth/public-config → basic */}
        <section className="about-page__section about-page__contact">
          <div className=" about-page__contact-inner">
            <div className="about-page__contact-main">
              <h2 className="about-page__section-title about-page__section-title--left">Contact us</h2>
              <dl className="about-page__contact-list">
                <div className="about-page__contact-row">
                  <dt>Support email</dt>
                  <dd>
                    {serviceEmail ? (
                      <a href={`mailto:${serviceEmail}`}>{serviceEmail}</a>
                    ) : (
                      <span className="about-page__contact-empty">Not configured</span>
                    )}
                  </dd>
                </div>
                <div className="about-page__contact-row">
                  <dt>Business inquiries</dt>
                  <dd>
                    {contactPhone ? (
                      <a href={`tel:${contactPhoneTelHref}`}>{contactPhone}</a>
                    ) : (
                      <span className="about-page__contact-empty">Not configured</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
            <div className="about-page__qrcode">
              {exchangeImageUrl ? (
                <img
                  className="about-page__qrcode-box about-page__qrcode-img"
                  src={exchangeImageUrl}
                  alt="Community QR code"
                />
              ) : (
                <div className="about-page__qrcode-box" aria-hidden="true" />
              )}
              <span className="about-page__qrcode-label">QR code</span>
            </div>
          </div>
        </section>

        <footer className="about-page__footer">
          <span>© {currentYear} AID Comic Drama Workshop</span>
        </footer>
      </div>
    </div>
  )
}
