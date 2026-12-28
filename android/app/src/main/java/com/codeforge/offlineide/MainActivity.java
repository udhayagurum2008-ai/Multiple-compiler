package com.codeforge.offlineide;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Offline-first Android WebView host for CodeForge Offline IDE.
 *
 * Serves the entire production build (including all WebAssembly compiler packs)
 * from assets/www/ under https://appassets.androidplatform.net/ so WASM, Web Workers,
 * IndexedDB, Cache Storage, and DecompressionStream run cleanly with zero internet access.
 */
public class MainActivity extends AppCompatActivity {

    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String APP_ORIGIN = "https://" + APP_HOST;
    private static final String START_URL = APP_ORIGIN + "/index.html";
    private static final String WWW_PREFIX = "www/";

    private static final Map<String, String> MIME_TYPES = new HashMap<>();

    static {
        MIME_TYPES.put("html", "text/html");
        MIME_TYPES.put("js", "text/javascript");
        MIME_TYPES.put("mjs", "text/javascript");
        MIME_TYPES.put("css", "text/css");
        MIME_TYPES.put("json", "application/json");
        MIME_TYPES.put("webmanifest", "application/manifest+json");
        MIME_TYPES.put("svg", "image/svg+xml");
        MIME_TYPES.put("png", "image/png");
        MIME_TYPES.put("jpg", "image/jpeg");
        MIME_TYPES.put("jpeg", "image/jpeg");
        MIME_TYPES.put("ico", "image/x-icon");
        MIME_TYPES.put("wasm", "application/wasm");
        MIME_TYPES.put("woff", "font/woff");
        MIME_TYPES.put("woff2", "font/woff2");
        MIME_TYPES.put("zip", "application/zip");
        MIME_TYPES.put("whl", "application/octet-stream");
        MIME_TYPES.put("bin", "application/octet-stream");
        MIME_TYPES.put("txt", "text/plain");
    }

    private static final String DOWNLOAD_BRIDGE_JS =
            "(function(){"
            + "if(window.__cfDownloadHooked)return;"
            + "window.__cfDownloadHooked=true;"
            + "function sendDataUrl(name,url){"
            + "  var parts=url.split(',');"
            + "  if(parts.length<2)return;"
            + "  var meta=parts[0];"
            + "  var m=meta.match(/^data:([^;,]+)/);"
            + "  var mime=m?m[1]:'application/octet-stream';"
            + "  var b64=meta.indexOf(';base64')>=0?parts[1]:btoa(unescape(encodeURIComponent(decodeURIComponent(parts[1]))));"
            + "  window.CodeForgeBridge.saveFile(name||'download.txt',mime,b64);"
            + "}"
            + "document.addEventListener('click',function(e){"
            + "  var a=e.target&&e.target.closest?e.target.closest('a[download]'):null;"
            + "  if(!a||!window.CodeForgeBridge)return;"
            + "  var href=a.getAttribute('href')||'';"
            + "  var name=a.getAttribute('download')||'download.txt';"
            + "  if(href.indexOf('data:')===0){e.preventDefault();sendDataUrl(name,href);}"
            + "  else if(href.indexOf('blob:')===0){"
            + "    e.preventDefault();"
            + "    fetch(href).then(function(r){return r.blob();}).then(function(b){"
            + "      var fr=new FileReader();"
            + "      fr.onload=function(){sendDataUrl(name,String(fr.result||''));};"
            + "      fr.readAsDataURL(b);"
            + "    }).catch(function(){});"
            + "  }"
            + "},true);"
            + "var origClick=HTMLAnchorElement.prototype.click;"
            + "HTMLAnchorElement.prototype.click=function(){"
            + "  if(this.hasAttribute('download')&&window.CodeForgeBridge){"
            + "    var href=this.getAttribute('href')||'';"
            + "    var name=this.getAttribute('download')||'download.txt';"
            + "    if(href.indexOf('data:')===0){sendDataUrl(name,href);return;}"
            + "    if(href.indexOf('blob:')===0){"
            + "      fetch(href).then(function(r){return r.blob();}).then(function(b){"
            + "        var fr=new FileReader();"
            + "        fr.onload=function(){sendDataUrl(name,String(fr.result||''));};"
            + "        fr.readAsDataURL(b);"
            + "      }).catch(function(){});"
            + "      return;"
            + "    }"
            + "  }"
            + "  return origClick.apply(this,arguments);"
            + "};"
            + "})();";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePathCallback == null) {
                    return;
                }
                Uri[] uris = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getData() != null) {
                        uris = new Uri[]{data.getData()};
                    } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        uris = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            uris[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    }
                }
                filePathCallback.onReceiveValue(uris);
                filePathCallback = null;
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0B1120"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B1120"));
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return windowInsets;
        });

        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new CodeForgeBridge(), "CodeForgeBridge");

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(APP_HOST)
                .addPathHandler("/", this::handleLocalAsset)
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return assetLoader.shouldInterceptRequest(uri);
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
                if (APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // No external browser available
                    }
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && url.startsWith(APP_ORIGIN)) {
                    view.evaluateJavascript(DOWNLOAD_BRIDGE_JS, null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Open source file"));
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Nullable
    private WebResourceResponse handleLocalAsset(@NonNull String rawPath) {
        String cleanPath = rawPath.startsWith("/") ? rawPath.substring(1) : rawPath;
        int qIdx = cleanPath.indexOf('?');
        if (qIdx >= 0) {
            cleanPath = cleanPath.substring(0, qIdx);
        }
        if (cleanPath.isEmpty()) {
            cleanPath = "index.html";
        }
        if (cleanPath.contains("..") || cleanPath.contains("\\")) {
            return new WebResourceResponse(
                    "text/plain",
                    "utf-8",
                    403,
                    "Forbidden",
                    Collections.emptyMap(),
                    new ByteArrayInputStream("Forbidden".getBytes(StandardCharsets.UTF_8))
            );
        }

        String assetPath = WWW_PREFIX + cleanPath;
        try {
            InputStream stream = getAssets().open(assetPath);
            String mime = resolveMimeType(cleanPath);
            String encoding = isTextMime(mime) ? "utf-8" : null;
            return new WebResourceResponse(mime, encoding, 200, "OK", Collections.emptyMap(), stream);
        } catch (IOException notFound) {
            // Never return index.html for missing compiler pack assets or static files with extensions
            if (cleanPath.startsWith("packs/") || cleanPath.startsWith("assets/") || cleanPath.contains(".")) {
                return new WebResourceResponse(
                        "text/plain",
                        "utf-8",
                        404,
                        "Not Found",
                        Collections.emptyMap(),
                        new ByteArrayInputStream("Not Found".getBytes(StandardCharsets.UTF_8))
                );
            }
            try {
                InputStream indexStream = getAssets().open(WWW_PREFIX + "index.html");
                return new WebResourceResponse("text/html", "utf-8", 200, "OK", Collections.emptyMap(), indexStream);
            } catch (IOException e) {
                return null;
            }
        }
    }

    private static String resolveMimeType(String path) {
        int dot = path.lastIndexOf('.');
        if (dot >= 0 && dot < path.length() - 1) {
            String ext = path.substring(dot + 1).toLowerCase(Locale.ROOT);
            String mapped = MIME_TYPES.get(ext);
            if (mapped != null) {
                return mapped;
            }
        }
        return "application/octet-stream";
    }

    private static boolean isTextMime(String mime) {
        return mime.startsWith("text/")
                || mime.equals("application/json")
                || mime.equals("application/manifest+json")
                || mime.equals("image/svg+xml");
    }

    private static String sanitizeFileName(String rawName) {
        String name = rawName == null ? "download.txt" : rawName.trim();
        name = name.replaceAll("[^A-Za-z0-9._-]", "_");
        while (name.startsWith(".") || name.startsWith("_")) {
            name = name.substring(1);
        }
        if (name.isEmpty()) {
            name = "download.txt";
        }
        if (name.length() > 80) {
            name = name.substring(0, 80);
        }
        return name;
    }

    private final class CodeForgeBridge {
        @JavascriptInterface
        public void saveFile(String rawFileName, String rawMimeType, String base64Data) {
            if (base64Data == null || base64Data.length() > 16 * 1024 * 1024) {
                return;
            }
            String fileName = sanitizeFileName(rawFileName);
            String mime = (rawMimeType != null && !rawMimeType.trim().isEmpty())
                    ? rawMimeType.trim()
                    : "application/octet-stream";
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                boolean saved = false;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (itemUri != null) {
                        try (OutputStream out = resolver.openOutputStream(itemUri)) {
                            if (out != null) {
                                out.write(bytes);
                                saved = true;
                            }
                        }
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null) {
                        if (!dir.exists()) {
                            //noinspection ResultOfMethodCallIgnored
                            dir.mkdirs();
                        }
                        File target = new File(dir, fileName);
                        try (FileOutputStream out = new FileOutputStream(target)) {
                            out.write(bytes);
                            saved = true;
                        }
                    }
                }
                final boolean ok = saved;
                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this,
                        ok ? "Saved " + fileName + " to Downloads" : "Could not save " + fileName,
                        Toast.LENGTH_SHORT
                ).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this,
                        "Could not save " + fileName,
                        Toast.LENGTH_SHORT
                ).show());
            }
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
