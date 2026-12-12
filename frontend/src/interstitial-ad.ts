import { Platform } from "react-native";

// Cole aqui o ID do seu bloco Intersticial criado no AdMob:
const INTERSTITIAL_ID = __DEV__
  ? "ca-app-pub-3940256099942544/1033173712" // ID oficial de teste do Google em modo dev
  : "ca-app-pub-1964430230651082/2779067260";

const POINTS_THRESHOLD = 6; // 3 ações de IA (3x2=6) ou 6 frases abertas (6x1=6)
const COOLDOWN_MS = 3 * 60 * 1000; // Mínimo de 2 minutos entre anúncios

let points = 0;
let lastShownAt = 0;
let interstitial: any = null;
let loaded = false;

function initAd() {
  if (Platform.OS === "web" || interstitial) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ads = require("react-native-google-mobile-ads");
    const { InterstitialAd, AdEventType } = ads;
    const ad = InterstitialAd.createForAdRequest(INTERSTITIAL_ID, {
      requestNonPersonalizedAdsOnly: false,
    });

    ad.addAdEventListener(AdEventType.LOADED, () => {
      loaded = true;
    });

    ad.addAdEventListener(AdEventType.CLOSED, () => {
      loaded = false;
      ad.load(); // Já pré-carrega o próximo anúncio em segundo plano
    });

    ad.addAdEventListener(AdEventType.ERROR, () => {
      loaded = false;
    });

    ad.load();
    interstitial = ad;
  } catch {
    // Ignora caso rode na web ou ambiente sem módulo nativo
  }
}

// Pré-carrega o primeiro anúncio assim que o app inicia
initAd();

export function trackAdAction(weight: 1 | 2) {
  if (Platform.OS === "web") return;
  if (!interstitial) initAd();

  points += weight;
  const now = Date.now();

  if (points >= POINTS_THRESHOLD && now - lastShownAt >= COOLDOWN_MS) {
    if (loaded && interstitial) {
      points = 0;
      lastShownAt = now;
      try {
        interstitial.show();
      } catch {
        // Nunca trava o fluxo do usuário se falhar ao abrir
      }
    } else if (interstitial) {
      interstitial.load();
    }
  }
}
