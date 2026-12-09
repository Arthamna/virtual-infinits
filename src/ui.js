import { createInfinitsWordmarkSVG } from './scene/signage'

export function createParkUI({
    locations,
    timePresets,
    onSelectLocation,
    onChangeMode,
    onSelectTime,
    onToggleSimplify,
    onTakePhoto
}) {
    const app = document.createElement('div')
    app.className = 'park-app'

    // Top bar
    const header = document.createElement('header')
    header.className = 'park-header'

    const SIDEBAR_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/></svg>`

    let sidebarOpen = true
    app.dataset.sidebar = 'open'

    const sidebarToggle = document.createElement('button')
    sidebarToggle.type = 'button'
    sidebarToggle.className = 'park-sidebar-toggle'
    sidebarToggle.title = 'Buka / Tutup Sidebar'
    sidebarToggle.innerHTML = SIDEBAR_ICON
    sidebarToggle.addEventListener('click', () => {
        sidebarOpen = !sidebarOpen
        app.dataset.sidebar = sidebarOpen ? 'open' : 'collapsed'
    })

    const brand = document.createElement('div')
    brand.className = 'park-ui-brand'
    brand.innerHTML = createInfinitsWordmarkSVG()
    brand.appendChild(sidebarToggle)

    const modeSwitch = document.createElement('div')
    modeSwitch.className = 'park-mode-switch'

    const webBtn = document.createElement('button')
    webBtn.type = 'button'
    webBtn.className = 'park-mode-btn'
    webBtn.textContent = 'Web'
    webBtn.addEventListener('click', () => onChangeMode('web'))

    const walkBtn = document.createElement('button')
    walkBtn.type = 'button'
    walkBtn.className = 'park-mode-btn'
    walkBtn.textContent = 'Jalan-Jalan (V)'
    walkBtn.addEventListener('click', () => onChangeMode('walk'))

    const SUN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`
    const MOON_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`

    let currentTheme = localStorage.getItem('park-theme') === 'light' ? 'light' : 'dark'
    app.dataset.theme = currentTheme
    const defaultTimeForTheme = () =>
        timePresets.find((preset) => preset.id === (currentTheme === 'light' ? 'morning' : 'dusk')) || timePresets[0]

    const themeBtn = document.createElement('button')
    themeBtn.type = 'button'
    themeBtn.className = 'park-theme-btn'
    const syncThemeBtn = () => {
        const isLight = currentTheme === 'light'
        themeBtn.innerHTML = `${isLight ? MOON_ICON : SUN_ICON}<span>${isLight ? 'Dark' : 'Light'}</span>`
    }
    syncThemeBtn()
    themeBtn.addEventListener('click', () => {
        currentTheme = currentTheme === 'dark' ? 'light' : 'dark'
        app.dataset.theme = currentTheme
        localStorage.setItem('park-theme', currentTheme)
        syncThemeBtn()
        selectTime(defaultTimeForTheme())
    })

    modeSwitch.append(webBtn, walkBtn)
    header.append(brand, modeSwitch, themeBtn)

    // Workspace: left rail + framed 3D viewport
    const workspace = document.createElement('div')
    workspace.className = 'park-workspace'

    const sidebar = document.createElement('aside')
    sidebar.className = 'park-sidebar'

    // Sidebar top row: section label
    const sidebarTopRow = document.createElement('div')
    sidebarTopRow.className = 'park-sidebar-top'
    const topLabel = document.createElement('div')
    topLabel.className = 'park-section-label'
    topLabel.textContent = 'Lokasi'
    sidebarTopRow.append(topLabel)

    // Locations section (Web mode)
    const locSection = document.createElement('div')
    locSection.className = 'park-section'

    const locList = document.createElement('div')
    locList.className = 'park-location-list'

    const locCaption = document.createElement('div')
    locCaption.className = 'park-location-caption'
    const locTitle = document.createElement('strong')
    const locDesc = document.createElement('span')
    locCaption.append(locTitle, locDesc)

    const buttonsById = new Map()
    for (const loc of locations) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'park-loc-btn'
        btn.textContent = loc.label
        btn.addEventListener('click', () => {
            setActiveLocation(loc.id)
            onSelectLocation(loc)
        })
        locList.appendChild(btn)
        buttonsById.set(loc.id, btn)
    }

    locSection.append(locList, locCaption)

    // Walk guide section (Walk mode)
    const walkSection = document.createElement('div')
    walkSection.className = 'park-section'
    walkSection.innerHTML = `
        <div class="park-walk-guide">
            Klik di dalam frame untuk arah kamera.<br/>
            <span>WASD</span> Jalan / Berenang<br/>
            <span>Shift</span> Lari / Cepat<br/>
            <span>Space</span> Lompat / Naik<br/>
            <span>C</span> Menyelam<br/>
            <span>ESC</span> Lepas kursor<br/>
            <span>V</span> Ganti mode
        </div>
    `

    // Bottom utility controls (outside the frame)
    const footerControls = document.createElement('div')
    footerControls.className = 'park-footer-controls'

    const timeLabel = document.createElement('div')
    timeLabel.className = 'park-section-label'
    timeLabel.textContent = 'Waktu'

    const timeRow = document.createElement('div')
    timeRow.className = 'park-time-row'
    const timeBtns = new Map()
    for (const t of timePresets) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'park-ctrl-btn'
        btn.textContent = t.label
        btn.addEventListener('click', () => selectTime(t))
        timeRow.appendChild(btn)
        timeBtns.set(t.id, btn)
    }

    const actionRow = document.createElement('div')
    actionRow.className = 'park-action-row'

    const simplifyBtn = document.createElement('button')
    simplifyBtn.type = 'button'
    simplifyBtn.className = 'park-ctrl-btn'
    simplifyBtn.textContent = 'Hemat GPU'
    let simplifyOn = false
    simplifyBtn.addEventListener('click', () => {
        simplifyOn = !simplifyOn
        simplifyBtn.classList.toggle('active', simplifyOn)
        onToggleSimplify(simplifyOn)
    })

    const photoBtn = document.createElement('button')
    photoBtn.type = 'button'
    photoBtn.className = 'park-ctrl-btn'
    photoBtn.textContent = 'Foto 4K'
    photoBtn.addEventListener('click', () => onTakePhoto())

    actionRow.append(simplifyBtn, photoBtn)
    footerControls.append(timeLabel, timeRow, actionRow)

    const sidebarMain = document.createElement('div')
    sidebarMain.className = 'park-section'
    sidebarMain.append(sidebarTopRow, locSection, walkSection)

    sidebar.append(sidebarMain, footerControls)

    // Framed 3D viewport
    const viewportFrame = document.createElement('main')
    viewportFrame.className = 'park-viewport-frame'

    workspace.append(sidebar, viewportFrame)

    // Minimal Welcome Overlay
    const subText = 'Jelajahi Taman Tekno Sains ITS secara interaktif melalui tur kamera atau berjalan langsung di area taman.'
    let charIdx = 0
    const subHTML = subText
        .split(' ')
        .map((word) => {
            const chars = [...word]
                .map((ch) => `<span class="park-sub-char" style="--char-i:${charIdx++}">${ch}</span>`)
                .join('')
            return `<span class="park-sub-word">${chars}</span>`
        })
        .join(' ')

    const welcome = document.createElement('div')
    welcome.className = 'park-welcome'
    welcome.innerHTML = `
        <div class="park-welcome-card">
            ${createInfinitsWordmarkSVG()}
            <p class="park-welcome-sub">${subHTML}</p>
            <div class="park-welcome-actions">
                <button type="button" class="park-welcome-btn primary" data-enter="web">Mulai Tur Web</button>
                <button type="button" class="park-welcome-btn" data-enter="walk">Mode Jalan-Jalan</button>
            </div>
        </div>
    `

    const dismissWelcome = (mode) => {
        welcome.classList.add('hidden')
        onChangeMode(mode, { fromWelcome: true })
    }
    welcome.querySelector('[data-enter="web"]').addEventListener('click', () => dismissWelcome('web'))
    welcome.querySelector('[data-enter="walk"]').addEventListener('click', () => dismissWelcome('walk'))

    app.append(header, workspace, welcome)
    document.body.appendChild(app)

    function setActiveLocation(id) {
        const loc = locations.find((l) => l.id === id) || locations[0]
        for (const [btnId, btn] of buttonsById.entries()) {
            btn.classList.toggle('active', btnId === loc.id)
        }
        locTitle.textContent = loc.title
        locDesc.textContent = loc.desc
    }

    function setActiveTime(id) {
        for (const [btnId, btn] of timeBtns.entries()) {
            btn.classList.toggle('active', btnId === id)
        }
    }

    function selectTime(preset) {
        setActiveTime(preset.id)
        onSelectTime(preset.hour)
    }

    function setMode(mode) {
        const isWeb = mode === 'web'
        webBtn.classList.toggle('active', isWeb)
        walkBtn.classList.toggle('active', !isWeb)
        locSection.style.display = isWeb ? 'flex' : 'none'
        walkSection.style.display = isWeb ? 'none' : 'flex'
        topLabel.textContent = isWeb ? 'Lokasi' : 'Kontrol'
    }

    setActiveLocation(locations[0].id)
    const initialTime = defaultTimeForTheme()
    setActiveTime(initialTime.id)

    return {
        viewportFrame,
        initialHour: initialTime.hour,
        setMode,
        setActiveLocation,
        setActiveTime
    }
}
