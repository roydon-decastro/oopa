package ph.athom.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.util.HashSet;
import java.util.Set;

/**
 * Shows the Athom site full screen, and adds what a page can't do by itself inside an app: choosing or taking
 * photos, phone and email links, downloading bill PDFs, printing, and a message when there's no connection.
 */
public class MainActivity extends Activity {
    private static final int PICK_PHOTOS = 1;

    // A page in an app can't print or copy by itself, so those two calls are passed to the app.
    private static final String BRIDGE =
        "(function(){if(window.__athomApp||!window.AthomApp)return;window.__athomApp=true;"
            + "window.print=function(){AthomApp.print()};"
            + "try{navigator.clipboard.writeText=function(t){AthomApp.copy(String(t));return Promise.resolve()}}catch(e){}})()";

    private Uri site;
    private FrameLayout root;
    private WebView web;
    private View offline;
    private ProgressBar progress;
    private boolean failed;
    private ValueCallback<Uri[]> photoCallback;
    private Uri cameraPhoto;
    private final Set<Long> downloads = new HashSet<>();

    private final BroadcastReceiver downloadDone = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            openDownload(intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1));
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        site = Uri.parse(getString(R.string.site_url));

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.page));
        offline = offlineView();
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.GONE);
        addWebView();
        root.addView(offline, fill());
        root.addView(progress, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(4), Gravity.TOP));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 27) { // dark buttons on a light bar; Android 8.0 can't do that, so its bar stays black
            getWindow().setNavigationBarColor(getColor(R.color.page));
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
        if (Build.VERSION.SDK_INT >= 30) keepClearOfBars();

        IntentFilter done = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadDone, done, Context.RECEIVER_EXPORTED);
        else registerReceiver(downloadDone, done);

        if (state == null || web.restoreState(state) == null) web.loadUrl(site.toString());
    }

    /** From Android 15 apps draw behind the status bar, the gesture bar and the keyboard. Keep the page out from under them. */
    private void keepClearOfBars() {
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private void addWebView() {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(true); // links that open a new tab go to onCreateWindow
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " AthomApp/" + version());
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Bridge(), "AthomApp");
        web.setDownloadListener((url, agent, disposition, type, length) -> download(url, disposition, type));
        root.addView(web, 0, fill());
    }

    private final class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Frames inside a page, such as the sign-up security check, load where they are.
            if (!request.isForMainFrame() || isSite(request.getUrl())) return false;
            openOutside(request.getUrl());
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            failed = false;
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            view.evaluateJavascript(BRIDGE, null);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(BRIDGE, null);
            if (!failed) offline.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            failed = true;
            offline.setVisibility(View.VISIBLE);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Android stopped the page to free memory. Start it again instead of closing the app.
            String url = view.getUrl();
            root.removeView(view);
            view.destroy();
            addWebView();
            web.loadUrl(url != null && isSite(Uri.parse(url)) ? url : site.toString());
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int percent) {
            progress.setProgress(percent);
            progress.setVisibility(percent < 100 ? View.VISIBLE : View.GONE);
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (photoCallback != null) photoCallback.onReceiveValue(null);
            photoCallback = callback;
            return choosePhotos(params);
        }

        /** A link that opens a new tab: show it in the phone's browser, so the page (and any form on it) stays as it was. */
        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean byUser, Message result) {
            if (!byUser) return false;
            WebView probe = new WebView(MainActivity.this);
            probe.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                    openOutside(request.getUrl());
                    v.post(v::destroy);
                    return true;
                }
            });
            ((WebView.WebViewTransport) result.obj).setWebView(probe);
            result.sendToTarget();
            return true;
        }
    }

    /** What the page may ask of the app. Keep this small: anything the page loads can call it. */
    private final class Bridge {
        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> getSystemService(PrintManager.class).print(getString(R.string.print_title),
                web.createPrintDocumentAdapter(getString(R.string.print_title)), new PrintAttributes.Builder().build()));
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Athom", text)));
        }
    }

    private boolean isSite(Uri url) {
        return site.getScheme().equals(url.getScheme()) && site.getAuthority().equalsIgnoreCase(url.getAuthority());
    }

    /** Phone numbers, emails and other websites open in the app that handles them. */
    private void openOutside(Uri url) {
        String scheme = url.getScheme() == null ? "" : url.getScheme();
        String action;
        switch (scheme) {
            case "tel": action = Intent.ACTION_DIAL; break;
            case "mailto": action = Intent.ACTION_SENDTO; break;
            case "http": case "https": case "sms": action = Intent.ACTION_VIEW; break;
            default: return;
        }
        start(new Intent(action, url));
    }

    private void start(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            say(getString(R.string.no_app));
        }
    }

    // --- Photos

    private boolean choosePhotos(WebChromeClient.FileChooserParams params) {
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        Intent chooser = Intent.createChooser(pick, getString(R.string.photo_source));
        cameraPhoto = null;
        if (Build.VERSION.SDK_INT >= 29) { // older phones would need a storage permission, so they only get the gallery
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.DISPLAY_NAME, "Athom " + System.currentTimeMillis() + ".jpg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Athom");
                cameraPhoto = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                // Create the empty file now: Android's media scan removes gallery entries that have no file.
                getContentResolver().openOutputStream(cameraPhoto).close();
                Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, cameraPhoto)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                camera.setClipData(ClipData.newRawUri("", cameraPhoto));
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] {camera});
            } catch (IOException | RuntimeException e) {
                dropCameraPhoto(); // no shared storage right now: gallery only
            }
        }
        try {
            startActivityForResult(chooser, PICK_PHOTOS);
            return true;
        } catch (ActivityNotFoundException e) {
            dropCameraPhoto();
            photoCallback = null;
            say(getString(R.string.no_app));
            return false;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK_PHOTOS) return;
        Uri[] picked = null;
        if (result == RESULT_OK) {
            if (data != null && data.getClipData() != null && !isCameraPhoto(data.getClipData().getItemAt(0).getUri())) {
                ClipData clip = data.getClipData();
                picked = new Uri[clip.getItemCount()];
                for (int i = 0; i < picked.length; i++) picked[i] = clip.getItemAt(i).getUri();
            } else if (data != null && data.getData() != null && !isCameraPhoto(data.getData())) {
                picked = new Uri[] {data.getData()};
            } else if (cameraPhoto != null) {
                picked = new Uri[] {cameraPhoto};
                cameraPhoto = null; // keep it
            }
        }
        dropCameraPhoto();
        if (photoCallback != null) photoCallback.onReceiveValue(picked);
        photoCallback = null;
    }

    private boolean isCameraPhoto(Uri uri) {
        return uri == null || uri.equals(cameraPhoto);
    }

    /** The camera needs a place to save to before it opens. Remove it if no photo was taken. */
    private void dropCameraPhoto() {
        if (cameraPhoto == null) return;
        try {
            getContentResolver().delete(cameraPhoto, null, null);
        } catch (RuntimeException e) {
            // Already gone.
        }
        cameraPhoto = null;
    }

    // --- Downloads (bill PDFs)

    private void download(String url, String disposition, String type) {
        if (!isSite(Uri.parse(url))) {
            openOutside(Uri.parse(url));
            return;
        }
        String name = URLUtil.guessFileName(url, disposition, type);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url)).setTitle(name).setMimeType(type)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        String cookies = CookieManager.getInstance().getCookie(url); // bills are only for the logged-in renter or owner
        if (cookies != null) r.addRequestHeader("Cookie", cookies);
        if (Build.VERSION.SDK_INT >= 29) r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
        else r.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name);
        downloads.add(getSystemService(DownloadManager.class).enqueue(r));
        say(getString(R.string.downloading, name));
    }

    private void openDownload(long id) {
        if (!downloads.remove(id)) return;
        DownloadManager manager = getSystemService(DownloadManager.class);
        Uri file = manager.getUriForDownloadedFile(id); // null if it failed
        if (file == null) say(getString(R.string.download_failed));
        else start(new Intent(Intent.ACTION_VIEW).setDataAndType(file, manager.getMimeTypeForDownloadedFile(id))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }

    // --- Screen

    private View offlineView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.page));
        box.setPadding(dp(32), dp(32), dp(32), dp(32));
        box.setClickable(true); // so taps don't reach the page behind it
        box.addView(text(R.string.offline_title, 24, R.color.ink));
        TextView more = text(R.string.offline_text, 16, R.color.ink);
        more.setPadding(0, dp(8), 0, dp(24));
        box.addView(more);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setAllCaps(false);
        retry.setTextColor(Color.WHITE);
        retry.setBackgroundResource(R.drawable.button);
        retry.setPadding(dp(32), 0, dp(32), 0);
        retry.setOnClickListener(v -> {
            if (web.getUrl() == null) web.loadUrl(site.toString());
            else web.reload();
        });
        box.addView(retry, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        box.setVisibility(View.GONE);
        return box;
    }

    private TextView text(int string, int size, int color) {
        TextView t = new TextView(this);
        t.setText(string);
        t.setTextSize(size);
        t.setTextColor(getColor(color));
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private FrameLayout.LayoutParams fill() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    private void say(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    @Override
    public void onBackPressed() {
        if (offline.getVisibility() != View.VISIBLE && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush(); // stay logged in if Android closes the app
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(downloadDone);
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
