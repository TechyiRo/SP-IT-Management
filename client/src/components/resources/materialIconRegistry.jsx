import React, { useMemo, useState } from 'react';
import { icons as lucideIcons } from 'lucide-react';
import {
    FaWindows, FaLinux, FaUbuntu, FaApple, FaAndroid, FaRedhat, FaCentos,
    FaFedora, FaSuse, FaRaspberryPi, FaShieldAlt, FaWifi, FaNetworkWired,
    FaServer, FaVideo, FaFingerprint, FaDesktop, FaLaptop, FaMicrochip,
    FaHdd, FaMemory, FaCloud, FaDatabase, FaLock, FaKey, FaPrint, FaPlug,
    FaBatteryFull, FaTools, FaEthernet, FaBroadcastTower, FaSatelliteDish,
    FaDoorOpen, FaIdBadge, FaUserShield, FaFire, FaDocker, FaAws, FaMicrosoft
} from 'react-icons/fa';

// FontAwesome IT / OS / Hardware icon map (prefixed with "fa:")
const FA_ICONS = {
    'fa:FaWindows': FaWindows,
    'fa:FaLinux': FaLinux,
    'fa:FaUbuntu': FaUbuntu,
    'fa:FaApple': FaApple,
    'fa:FaAndroid': FaAndroid,
    'fa:FaRedhat': FaRedhat,
    'fa:FaCentos': FaCentos,
    'fa:FaFedora': FaFedora,
    'fa:FaSuse': FaSuse,
    'fa:FaRaspberryPi': FaRaspberryPi,
    'fa:FaShieldAlt': FaShieldAlt,
    'fa:FaWifi': FaWifi,
    'fa:FaNetworkWired': FaNetworkWired,
    'fa:FaServer': FaServer,
    'fa:FaVideo': FaVideo,
    'fa:FaFingerprint': FaFingerprint,
    'fa:FaDesktop': FaDesktop,
    'fa:FaLaptop': FaLaptop,
    'fa:FaMicrochip': FaMicrochip,
    'fa:FaHdd': FaHdd,
    'fa:FaMemory': FaMemory,
    'fa:FaCloud': FaCloud,
    'fa:FaDatabase': FaDatabase,
    'fa:FaLock': FaLock,
    'fa:FaKey': FaKey,
    'fa:FaPrint': FaPrint,
    'fa:FaPlug': FaPlug,
    'fa:FaBatteryFull': FaBatteryFull,
    'fa:FaTools': FaTools,
    'fa:FaEthernet': FaEthernet,
    'fa:FaBroadcastTower': FaBroadcastTower,
    'fa:FaSatelliteDish': FaSatelliteDish,
    'fa:FaDoorOpen': FaDoorOpen,
    'fa:FaIdBadge': FaIdBadge,
    'fa:FaUserShield': FaUserShield,
    'fa:FaFire': FaFire,
    'fa:FaDocker': FaDocker,
    'fa:FaAws': FaAws,
    'fa:FaMicrosoft': FaMicrosoft
};

// Curated IT, Networking, Security, Surveillance & OS presets with rich search aliases
export const CURATED_IT_ICONS = [
    // Networking & Security
    { id: 'Shield', label: 'Firewall', group: 'security', keywords: 'firewall security sonicwall fortinet sophos utm defense shield' },
    { id: 'Flame', label: 'Fire / Firewall', group: 'security', keywords: 'firewall fire threat protection utm' },
    { id: 'ShieldCheck', label: 'Antivirus / Security', group: 'security', keywords: 'antivirus endpoint security firewall safe check' },
    { id: 'fa:FaShieldAlt', label: 'Security Shield', group: 'security', keywords: 'firewall security cyber guard shield' },
    { id: 'Wifi', label: 'Access Point (WiFi)', group: 'network', keywords: 'access point ap wifi wireless aruba unifi netgear hotspot' },
    { id: 'Radio', label: 'Wireless AP', group: 'network', keywords: 'access point wireless signal antenna ap radio' },
    { id: 'Network', label: 'Network Switch', group: 'network', keywords: 'switch lan network hub cisco aruba dlink poe' },
    { id: 'fa:FaNetworkWired', label: 'Managed Switch', group: 'network', keywords: 'switch wired lan ethernet network patch' },
    { id: 'Router', label: 'Router', group: 'network', keywords: 'router gateway isp broadband modem mikrotik cisco' },
    { id: 'fa:FaEthernet', label: 'Ethernet / Patch', group: 'network', keywords: 'ethernet cable lan port switch patch cord' },
    { id: 'Cable', label: 'Cables / Fiber', group: 'network', keywords: 'cable cat6 fiber patch cord wire structured cabling' },
    { id: 'fa:FaBroadcastTower', label: 'Tower / P2P Link', group: 'network', keywords: 'wireless tower antenna p2p radio access point' },
    { id: 'fa:FaSatelliteDish', label: 'Dish / WAN Link', group: 'network', keywords: 'satellite dish link wireless wan' },
    { id: 'Globe', label: 'Internet / WAN', group: 'network', keywords: 'internet wan domain vpn dns globe' },

    // Access Control, Face Access & CCTV Surveillance
    { id: 'ScanFace', label: 'Face Access', group: 'security', keywords: 'face access biometric attendance recognition essl hikvision zkteco' },
    { id: 'Fingerprint', label: 'Biometric / Finger', group: 'security', keywords: 'biometric fingerprint attendance access control door' },
    { id: 'fa:FaFingerprint', label: 'Biometric Scan', group: 'security', keywords: 'fingerprint biometric access control' },
    { id: 'Cctv', label: 'CCTV Camera', group: 'security', keywords: 'cctv camera surveillance hikvision cpplus dahua ip camera nvr dvr' },
    { id: 'Camera', label: 'Camera', group: 'security', keywords: 'camera cctv photo surveillance lens' },
    { id: 'Video', label: 'Video / NVR / DVR', group: 'security', keywords: 'camera video nvr dvr recording cctv' },
    { id: 'Webcam', label: 'Webcam / Conferencing', group: 'security', keywords: 'webcam video conferencing camera meeting' },
    { id: 'DoorClosed', label: 'Door Access', group: 'security', keywords: 'door access control em lock rfid card' },
    { id: 'fa:FaDoorOpen', label: 'Access Control', group: 'security', keywords: 'door access entry biometric rfid' },
    { id: 'fa:FaIdBadge', label: 'RFID / Access Card', group: 'security', keywords: 'rfid id card badge access control' },
    { id: 'Lock', label: 'EM Lock / Security', group: 'security', keywords: 'lock security access door encrypt' },
    { id: 'KeyRound', label: 'License / Key', group: 'security', keywords: 'license key software activation antivirus os' },

    // Operating Systems & Cloud
    { id: 'fa:FaWindows', label: 'Windows OS', group: 'os', keywords: 'os windows microsoft win11 win10 server license' },
    { id: 'fa:FaLinux', label: 'Linux OS', group: 'os', keywords: 'os linux tux open source server unix' },
    { id: 'fa:FaUbuntu', label: 'Ubuntu Linux', group: 'os', keywords: 'os ubuntu linux server desktop' },
    { id: 'fa:FaRedhat', label: 'Red Hat (RHEL)', group: 'os', keywords: 'os redhat rhel linux enterprise' },
    { id: 'fa:FaCentos', label: 'CentOS Linux', group: 'os', keywords: 'os centos linux server' },
    { id: 'fa:FaFedora', label: 'Fedora Linux', group: 'os', keywords: 'os fedora linux' },
    { id: 'fa:FaSuse', label: 'SUSE Linux', group: 'os', keywords: 'os suse linux enterprise' },
    { id: 'fa:FaApple', label: 'macOS / Apple', group: 'os', keywords: 'os apple mac macos macbook ipad iphone' },
    { id: 'fa:FaAndroid', label: 'Android OS', group: 'os', keywords: 'os android mobile tablet' },
    { id: 'fa:FaMicrosoft', label: 'Microsoft 365 / OS', group: 'os', keywords: 'microsoft office 365 windows azure license os' },
    { id: 'fa:FaAws', label: 'AWS Cloud', group: 'os', keywords: 'aws amazon cloud hosting server' },
    { id: 'fa:FaDocker', label: 'Docker / Containers', group: 'os', keywords: 'docker container virtualization devops' },
    { id: 'Cloud', label: 'Cloud / Backup', group: 'os', keywords: 'cloud backup saas azure aws hosting' },
    { id: 'Terminal', label: 'OS / CLI / Software', group: 'os', keywords: 'os operating system terminal software script' },

    // Servers, Hardware, Power & Peripherals
    { id: 'Server', label: 'Server / Rack', group: 'hardware', keywords: 'server rack dell hp lenovo blade datacenter' },
    { id: 'Database', label: 'Storage / NAS / SAN', group: 'hardware', keywords: 'storage nas san synology qnap database backup' },
    { id: 'HardDrive', label: 'HDD / SSD Storage', group: 'hardware', keywords: 'hard drive hdd ssd nvme storage disk' },
    { id: 'Cpu', label: 'Processor / CPU', group: 'hardware', keywords: 'cpu processor intel amd chip hardware' },
    { id: 'MemoryStick', label: 'RAM / Memory', group: 'hardware', keywords: 'ram memory ddr4 ddr5 stick' },
    { id: 'Laptop', label: 'Laptop', group: 'hardware', keywords: 'laptop notebook dell hp lenovo thinkpad' },
    { id: 'Monitor', label: 'Desktop / Monitor', group: 'hardware', keywords: 'desktop monitor display screen pc workstation' },
    { id: 'Smartphone', label: 'Mobile / Tablet', group: 'hardware', keywords: 'mobile smartphone phone tablet android ios' },
    { id: 'Printer', label: 'Printer / Scanner', group: 'hardware', keywords: 'printer scanner hp canon epson copier' },
    { id: 'BatteryCharging', label: 'UPS / Power Backup', group: 'hardware', keywords: 'ups battery power backup apc luminous inverter' },
    { id: 'Zap', label: 'Power / PDU / PoE', group: 'hardware', keywords: 'power pdu poe electric surge adapter' },
    { id: 'Phone', label: 'IP Phone / EPABX', group: 'hardware', keywords: 'voip ip phone epabx intercom telecom grandstream' },
    { id: 'Headphones', label: 'Audio / Accessories', group: 'hardware', keywords: 'headphones headset audio mic accessories' },
    { id: 'Projector', label: 'Projector / AV', group: 'hardware', keywords: 'projector av display conference boardroom' },
    { id: 'Tv', label: 'Smart TV / Signage', group: 'hardware', keywords: 'tv display signage screen smart panel' },
    { id: 'fa:FaRaspberryPi', label: 'IoT / Mini PC', group: 'hardware', keywords: 'iot raspberry pi mini pc embedded' },
    { id: 'Wrench', label: 'AMC / Services', group: 'hardware', keywords: 'amc service maintenance installation support tools' },
    { id: 'Layers', label: 'General Category', group: 'hardware', keywords: 'general layers category material default' }
];

// Full searchable index combining Curated IT icons + ALL 1,668 Lucide icons
let cachedFullIconIndex = null;
export const getAllSearchableIcons = () => {
    if (cachedFullIconIndex) return cachedFullIconIndex;
    const seen = new Set();
    const list = [];

    CURATED_IT_ICONS.forEach((item) => {
        if (item.id.startsWith('fa:') ? FA_ICONS[item.id] : lucideIcons[item.id]) {
            seen.add(item.id);
            list.push({
                id: item.id,
                label: item.label,
                group: item.group,
                searchText: `${item.label} ${item.id} ${item.keywords}`.toLowerCase(),
                curated: true
            });
        }
    });

    Object.keys(lucideIcons).forEach((name) => {
        if (seen.has(name)) return;
        seen.add(name);
        // Convert CamelCase -> spaced words for natural searching (e.g. "ScanFace" -> "Scan Face")
        const spaced = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
        list.push({
            id: name,
            label: spaced,
            group: 'all',
            searchText: `${spaced} ${name}`.toLowerCase(),
            curated: false
        });
    });

    cachedFullIconIndex = list;
    return list;
};

export const CATEGORY_COLOR_PRESETS = [
    { name: 'Cyan', hex: '#06b6d4' },
    { name: 'Indigo', hex: '#6366f1' },
    { name: 'Purple', hex: '#a855f7' },
    { name: 'Emerald', hex: '#10b981' },
    { name: 'Blue', hex: '#3b82f6' },
    { name: 'Amber', hex: '#f59e0b' },
    { name: 'Rose', hex: '#f43f5e' },
    { name: 'Orange', hex: '#f97316' },
    { name: 'Teal', hex: '#14b8a6' },
    { name: 'Pink', hex: '#ec4899' },
    { name: 'Red', hex: '#ef4444' },
    { name: 'Lime', hex: '#84cc16' }
];

// Smart fallback icon based on category name when user hasn't picked a custom icon yet
const guessDefaultIconId = (categoryName = '') => {
    const n = categoryName.toLowerCase();
    if (n.includes('firewall')) return 'Shield';
    if (n.includes('access point') || n.includes('wifi') || n.includes('wi-fi') || n.includes('wireless')) return 'Wifi';
    if (n.includes('switch')) return 'Network';
    if (n.includes('router')) return 'Router';
    if (n.includes('face') || n.includes('biometric')) return 'ScanFace';
    if (n.includes('camera') || n.includes('cctv')) return 'Cctv';
    if (n.includes('windows')) return 'fa:FaWindows';
    if (n.includes('ubuntu')) return 'fa:FaUbuntu';
    if (n.includes('linux')) return 'fa:FaLinux';
    if (n.includes('apple') || n.includes('mac')) return 'fa:FaApple';
    if (n.includes('android')) return 'fa:FaAndroid';
    if (n.includes('server')) return 'Server';
    if (n.includes('laptop')) return 'Laptop';
    if (n.includes('desktop') || n.includes('monitor')) return 'Monitor';
    if (n.includes('printer')) return 'Printer';
    if (n.includes('ups') || n.includes('battery')) return 'BatteryCharging';
    if (n.includes('cable') || n.includes('fiber')) return 'Cable';
    if (n.includes('cloud')) return 'Cloud';
    return 'Layers';
};

export const resolveCategoryIconComponent = (iconId, categoryName = '') => {
    const id = iconId || guessDefaultIconId(categoryName);
    if (id.startsWith('fa:') && FA_ICONS[id]) return FA_ICONS[id];
    if (lucideIcons[id]) return lucideIcons[id];
    return lucideIcons.Layers;
};

export const MaterialCategoryIcon = ({ iconId, categoryName = '', size = 22, className = '', style }) => {
    const IconComp = resolveCategoryIconComponent(iconId, categoryName);
    return <IconComp size={size} className={className} style={style} />;
};

// Reusable Color + 1,700+ Searchable Icon Picker UI
export const CategoryAppearancePicker = ({ icon, color, onChangeIcon, onChangeColor, previewName = 'Category' }) => {
    const [iconQuery, setIconQuery] = useState('');
    const [iconTab, setIconTab] = useState('popular'); // popular | os | security | network | hardware | all
    const [visibleLimit, setVisibleLimit] = useState(72);

    const allIcons = useMemo(() => getAllSearchableIcons(), []);

    const filteredIcons = useMemo(() => {
        const q = iconQuery.trim().toLowerCase();
        if (q) {
            // Search across ALL 1,700+ icons, showing curated matches first
            return allIcons.filter(ic => ic.searchText.includes(q));
        }
        if (iconTab === 'popular') return allIcons.filter(ic => ic.curated);
        if (iconTab === 'all') return allIcons;
        return allIcons.filter(ic => ic.group === iconTab);
    }, [allIcons, iconQuery, iconTab]);

    const displayedIcons = filteredIcons.slice(0, visibleLimit);
    const activeColor = color || '#06b6d4';

    return (
        <div className="space-y-4">
            {/* Live Preview Pill */}
            <div
                className="p-3.5 rounded-2xl border flex items-center gap-3.5 transition-all"
                style={{
                    background: `linear-gradient(135deg, ${activeColor}22 0%, rgba(15,23,42,0.7) 100%)`,
                    borderColor: `${activeColor}55`
                }}
            >
                <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-lg"
                    style={{
                        backgroundColor: `${activeColor}28`,
                        borderColor: `${activeColor}66`,
                        color: activeColor
                    }}
                >
                    <MaterialCategoryIcon iconId={icon} categoryName={previewName} size={24} />
                </div>
                <div className="min-w-0">
                    <div className="text-sm font-black text-white truncate">{previewName || 'Category Preview'}</div>
                    <div className="text-[11px] text-slate-300 font-mono">
                        Icon: {icon ? icon.replace(/^fa:/, '') : 'Auto'} • Color: {activeColor}
                    </div>
                </div>
            </div>

            {/* Color Swatches + Custom Color Picker */}
            <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Choose Card Color</label>
                <div className="flex flex-wrap items-center gap-2">
                    {CATEGORY_COLOR_PRESETS.map((preset) => {
                        const isSelected = activeColor.toLowerCase() === preset.hex.toLowerCase();
                        return (
                            <button
                                key={preset.hex}
                                type="button"
                                title={preset.name}
                                onClick={() => onChangeColor(preset.hex)}
                                className={`w-8 h-8 rounded-xl transition-all flex items-center justify-center border-2 ${
                                    isSelected ? 'scale-110 border-white shadow-lg' : 'border-white/15 hover:scale-105'
                                }`}
                                style={{ backgroundColor: preset.hex }}
                            />
                        );
                    })}
                    {/* Custom Hex Color Input */}
                    <label
                        className="h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer"
                        title="Pick any custom color"
                    >
                        <input
                            type="color"
                            value={activeColor.startsWith('#') ? activeColor : '#06b6d4'}
                            onChange={(e) => onChangeColor(e.target.value)}
                            className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                        />
                        <span>Custom</span>
                    </label>
                </div>
            </div>

            {/* 1,700+ Searchable Icon Picker */}
            <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold text-slate-300 uppercase">
                        Choose Icon ({allIcons.length.toLocaleString()}+ Icons)
                    </label>
                    <span className="text-[10px] text-cyan-300 font-semibold">
                        Search: firewall, wifi, switch, face, camera, windows, linux...
                    </span>
                </div>

                <input
                    type="text"
                    placeholder="Search 1,700+ icons (Firewall, Access Point, Switch, Face, Camera, Windows, Linux, OS...)"
                    value={iconQuery}
                    onChange={(e) => { setIconQuery(e.target.value); setVisibleLimit(72); }}
                    className="glass-input w-full py-2 px-3 text-xs"
                />

                {!iconQuery.trim() && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {[
                            { id: 'popular', label: 'IT Quick Picks' },
                            { id: 'security', label: 'Firewall & Camera' },
                            { id: 'network', label: 'Switch & WiFi' },
                            { id: 'os', label: 'OS & Cloud' },
                            { id: 'hardware', label: 'Hardware' },
                            { id: 'all', label: `All (${allIcons.length})` }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => { setIconTab(tab.id); setVisibleLimit(72); }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${
                                    iconTab === tab.id
                                        ? 'bg-cyan-500 text-slate-950'
                                        : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                )}

                <div className="max-h-52 overflow-y-auto custom-scrollbar p-2 rounded-xl bg-black/35 border border-white/10">
                    {displayedIcons.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400">
                            No matching icons for &ldquo;{iconQuery}&rdquo;
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
                                {displayedIcons.map((item) => {
                                    const IconComp = resolveCategoryIconComponent(item.id);
                                    const isSelected = icon === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            title={item.label}
                                            onClick={() => onChangeIcon(item.id)}
                                            className={`p-2 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${
                                                isSelected
                                                    ? 'bg-white/15 border-white text-white scale-105 shadow-md'
                                                    : 'bg-white/[0.03] border-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                                            }`}
                                            style={isSelected ? { borderColor: activeColor, color: activeColor } : undefined}
                                        >
                                            <IconComp size={18} />
                                            <span className="text-[9px] leading-tight truncate w-full text-center text-slate-300">
                                                {item.label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            {filteredIcons.length > visibleLimit && (
                                <button
                                    type="button"
                                    onClick={() => setVisibleLimit(prev => prev + 96)}
                                    className="w-full mt-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-cyan-300"
                                >
                                    Load More Icons ({filteredIcons.length - visibleLimit} remaining)
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
