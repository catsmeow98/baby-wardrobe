package com.babywardrobe.app;

import android.content.res.Configuration;
import android.os.Bundle;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/** The app's screen. Registers the app's own native plugins before Capacitor starts. */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SubjectSegmenterPlugin.class);
        super.onCreate(savedInstanceState);
        matchSystemBars();
    }

    @Override
    public void onResume() {
        super.onResume();
        matchSystemBars();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        matchSystemBars();
    }

    /**
     * The page draws behind the phone's status bar and navigation buttons (edge to edge), in the light or dark look the
     * phone is set to. Without this the bar icons stay white, so on the light look the clock, battery and the back, home
     * and recents buttons vanish into the page. Dark icons on the light look, light icons on the dark one.
     */
    private void matchSystemBars() {
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(!night);
        bars.setAppearanceLightNavigationBars(!night);
    }
}
