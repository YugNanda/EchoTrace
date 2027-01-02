export type LanguageCode = 'en' | 'hi' | 'bn' | 'ta' | 'pa';

export interface LanguageMeta {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  shortLabel: string;
  speechLocale: 'en-IN' | 'hi-IN' | 'bn-IN' | 'ta-IN' | 'pa-IN';
  sttName: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English (India)',
    shortLabel: 'EN',
    speechLocale: 'en-IN',
    sttName: 'English',
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    shortLabel: 'हि',
    speechLocale: 'hi-IN',
    sttName: 'Hindi (Devanagari)',
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    shortLabel: 'বা',
    speechLocale: 'bn-IN',
    sttName: 'Bengali (বাংলা)',
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    shortLabel: 'த',
    speechLocale: 'ta-IN',
    sttName: 'Tamil (தமிழ்)',
  },
  {
    code: 'pa',
    nativeName: 'ਪੰਜਾਬੀ',
    englishName: 'Punjabi',
    shortLabel: 'ਪੰ',
    speechLocale: 'pa-IN',
    sttName: 'Punjabi (Gurmukhi)',
  },
];

export interface TranslationDictionary {
  langSwitcher: {
    label: string;
    heading: string;
    subheading: string;
  };
  common: {
    signIn: string;
    signOut: string;
    getStarted: string;
    createAccount: string;
    dashboard: string;
    backToHome: string;
    search: string;
    searchPlaceholder: string;
    noMatches: string;
    help: string;
    logout: string;
    settings: string;
    cancel: string;
    remove: string;
    save: string;
    retry: string;
    upload: string;
    analyze: string;
    liveApi: string;
    demoMode: string;
    verifiedDemo: string;
    enrolled: string;
    empty: string;
    active: string;
    local: string;
    flagged: string;
    clean: string;
    close: string;
  };
  nav: {
    platform: string;
    protection: string;
    howItWorks: string;
    security: string;
    overview: string;
    voiceprintVault: string;
    voiceAnalysis: string;
    liveProtection: string;
    identityVerification: string;
    riskAssessment: string;
    incidentReports: string;
    cyberCell: string;
    emergencySupport: string;
    securitySettings: string;
    securityAlerts: string;
    liveFeed: string;
    noAlerts: string;
    supportTitle: string;
    supportBody: string;
    helplineLabel: string;
    helplineHint: string;
    workspace: string;
  };
  landing: {
    heroBadge: string;
    heroLine1: string;
    heroLine2: string;
    heroSubtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    metrics: [
      { label: string; value: string; detail: string },
      { label: string; value: string; detail: string },
      { label: string; value: string; detail: string },
    ];
    platformEyebrow: string;
    platformTitle: string;
    platformSubtitle: string;
    capabilities: Array<{
      index: string;
      title: string;
      description: string;
      meta: string;
    }>;
    protectionEyebrow: string;
    protectionTitle: string;
    protectionSubtitle: string;
    primaryControls: string;
    exposureSuffix: string;
    protectionLayers: Array<{
      vector: string;
      threatLevel: string;
      summary: string;
      controls: string[];
    }>;
    howEyebrow: string;
    howTitle: string;
    workflowSteps: Array<{
      step: string;
      title: string;
      description: string;
      spec: string;
    }>;
    securityEyebrow: string;
    securityTitle: string;
    securitySubtitle: string;
    importantNoticeLabel: string;
    importantNoticeBody: string;
    securityCtaPrimary: string;
    securityCtaSecondary: string;
    securityPosture: Array<{ label: string; detail: string }>;
    footerDesc: string;
    footerPlatform: string;
    footerAccess: string;
    footerEmergency: string;
    footerHelplineDesc: string;
    footerCopy: string;
    footerNote: string;
  };
  auth: {
    protectedPerimeter: string;
    loginPanelTitle: string;
    loginPanelDesc: string;
    signupPanelTitle: string;
    signupPanelDesc: string;
    accountAccess: string;
    signInHeading: string;
    signInSub: string;
    emailLabel: string;
    passwordLabel: string;
    rememberMe: string;
    forgotPassword: string;
    signInBtn: string;
    orContinueWith: string;
    continueGoogle: string;
    uiOnly: string;
    noAccount: string;
    createOne: string;
    backToSignIn: string;
    resetEyebrow: string;
    resetHeading: string;
    resetSub: string;
    sendCode: string;
    resend: string;
    resetBtn: string;
    enrollmentEyebrow: string;
    signupHeading: string;
    signupSub: string;
    fullNameLabel: string;
    workEmailLabel: string;
    confirmPasswordLabel: string;
    termsPrefix: string;
    termsLabel: string;
    andLabel: string;
    privacyLabel: string;
    haveAccount: string;
    signInLink: string;
    simulatedNote: string;
  };
  overview: {
    title: string;
    breadcrumb: string;
    kpiVoiceAnalyses: string;
    kpiVoiceAnalysesPeriod: string;
    kpiHighRisk: string;
    kpiHighRiskPeriod: string;
    kpiVoiceprints: string;
    kpiVoiceprintsPeriod: string;
    kpiSttEngine: string;
    kpiSttEnginePeriod: string;
    timelineTitle: string;
    noTimelineTitle: string;
    noTimelineDesc: string;
    analyzeRecording: string;
    threatDistTitle: string;
    incidentsSuffix: string;
    noThreatsTitle: string;
    noThreatsDesc: string;
    recentTitle: string;
    nlpEngine: string;
    cyberCell: string;
    colRecording: string;
    colProb: string;
    colClass: string;
    colDate: string;
    cleanHistoryTitle: string;
    cleanHistoryDesc: string;
    uploadRecording: string;
    alertsTitle: string;
  };
  voiceprint: {
    title: string;
    breadcrumb: string;
    bannerPrefix: string;
    bannerBold: string;
    bannerMid: string;
    bannerSuffix: string;
    enrollTitle: string;
    vaultCapacity: string;
    slotsRemaining: string;
    personName: string;
    personPlaceholder: string;
    relationship: string;
    autoMatchHint: string;
    recordingLive: string;
    recordLive: string;
    stopAndSave: string;
    uploadAudio: string;
    tip: string;
    enrolledProfilesTitle: string;
    testAgainstCall: string;
    emptyTitle: string;
    emptyDesc: string;
    autoMatchCues: string;
    pitchF0: string;
    range: string;
    centroid: string;
    bandProfile: string;
    deleteTitle: string;
    deleteConfirm: string;
  };
  voiceAnalysis: {
    title: string;
    breadcrumb: string;
    bannerText: string;
    uploadTitle: string;
    dropText: string;
    dropSub: string;
    speechLanguage: string;
    optionalTranscript: string;
    optionalPlaceholder: string;
    queueTitle: string;
    queueEmpty: string;
    emptyTitle: string;
    emptyDesc: string;
    enrollFirst: string;
    playRecording: string;
    pauseAudio: string;
    playPreview: string;
    pausePreview: string;
    captureLiveMic: string;
    stopMic: string;
    transcriptTitle: string;
    transcriptPlaceholder: string;
    classifyText: string;
    cloudStt: string;
    liveMic: string;
    textSupplied: string;
    needsTranscript: string;
    listeningLive: string;
    voiceprintMatchTitle: string;
    manageVault: string;
    detectedCuesLabel: string;
    matchedByCue: string;
    noVaultMsg: string;
    reuploadMsg: string;
    auxNote: string;
    riskScoreLabel: string;
    confidenceLabel: string;
    integrityLabel: string;
    summaryTitle: string;
    anomaliesTitle: string;
    noAnomalies: string;
    checksTitle: string;
    analyzing: string;
    highFraudRisk: string;
    steps: [string, string, string, string];
  };
  relationships: {
    Mother: string;
    Father: string;
    Brother: string;
    Sister: string;
    Spouse: string;
    Executive: string;
    Other: string;
  };
  moduleTitles: {
    liveProtectionTitle: string;
    liveProtectionBreadcrumb: string;
    identityTitle: string;
    identityBreadcrumb: string;
    riskTitle: string;
    riskBreadcrumb: string;
    incidentsTitle: string;
    incidentsBreadcrumb: string;
    cyberCellTitle: string;
    cyberCellBreadcrumb: string;
    emergencyTitle: string;
    emergencyBreadcrumb: string;
    profileTitle: string;
    profileBreadcrumb: string;
  };
}

