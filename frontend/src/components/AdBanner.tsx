import { Platform, View } from "react-native";

export function AdBanner({ variant = 0, testID = "ad-banner" }: { variant?: number; testID?: string }) {
  if (Platform.OS === "web") {
    return null;
  }

  const { BannerAd, BannerAdSize, TestIds } = require("react-native-google-mobile-ads");
  const BANNER_UNIT_ID = __DEV__
    ? TestIds.ADAPTIVE_BANNER
    : "ca-app-pub-1964430230651082/5096015512";

  return (
    <View testID={testID} style={{ alignItems: "center", justifyContent: "center", width: "100%" }}>
      <BannerAd
        unitId={BANNER_UNIT_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{
          requestNonPersonalizedAdsOnly: false,
        }}
      />
    </View>
  );
}
