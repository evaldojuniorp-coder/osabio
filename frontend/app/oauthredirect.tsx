import { Redirect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

import { useAuth } from "@/src/auth";
import { useTheme } from "@/src/theme";

WebBrowser.maybeCompleteAuthSession();

export default function OAuthRedirect() {
  const { user } = useAuth();
  const { colors } = useTheme();

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
  }, []);

  if (user) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}
