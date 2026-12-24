package tz.digitalelites.community;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import android.graphics.Color;
import java.io.*;
public class MainActivity extends Activity {
 WebView web;
 public void onCreate(Bundle state){
  super.onCreate(state);
  web=new WebView(this);android.widget.FrameLayout root=new android.widget.FrameLayout(this);root.addView(web);
  getWindow().setStatusBarColor(Color.rgb(9,9,11));
  getWindow().setNavigationBarColor(Color.rgb(9,9,11));
  getWindow().getDecorView().setSystemUiVisibility(0);
  if(android.os.Build.VERSION.SDK_INT>=35){
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets p=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(p.left,p.top,p.right,p.bottom);
    return WindowInsets.CONSUMED;
   });
  }
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  web.setWebChromeClient(new WebChromeClient());
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){if(req.isForMainFrame() && "https".equals(req.getUrl().getScheme()) && req.hasGesture()){
     try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,req.getUrl()));}
     catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(v.getContext(),"Hakuna kivinjari",0).show();}
    }
    return true;}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    if("https".equals(req.getUrl().getScheme()) && ("creative-pros-tz.vercel.app".equals(req.getUrl().getHost()) || req.getUrl().getHost()!=null && req.getUrl().getHost().endsWith(".supabase.co")))return null;
    String path=req.getUrl().getLastPathSegment();
    if("creativepros.invalid".equals(req.getUrl().getHost())&&path!=null&&path.matches("index[.]html|app[.]js|sdk[.]js|(logo|brand|community|join|login|lessons)[.]webp|icons[.]ttf|style[.]css")){
     String type=path.endsWith("css")?"text/css":path.endsWith("html")?"text/html":path.endsWith("js")?"application/javascript":path.endsWith("ttf")?"font/ttf":"image/webp";
     try{return new WebResourceResponse(type,type.startsWith("font")||type.startsWith("image")?null:"UTF-8",getAssets().open(path));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",null);
   }
  });
  setContentView(root);web.loadUrl("https://creativepros.invalid/index.html");
 }
 public void onBackPressed(){web.evaluateJavascript("window.goBack && window.goBack()",r->{if(!"true".equals(r))finish();});}
}
