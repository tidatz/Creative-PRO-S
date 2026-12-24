package tz.digitalelites.community;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import android.graphics.Color;
import java.io.*;
public class MainActivity extends Activity {
 private boolean prompting=false, locked=false, foreground=false;
 private android.os.CancellationSignal authSignal;
 private int authenticators(){
   return android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG |
          android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL;
 }
 private boolean availableLock(){
   if(android.os.Build.VERSION.SDK_INT<30)return false;
   android.hardware.biometrics.BiometricManager manager=getSystemService(android.hardware.biometrics.BiometricManager.class);
   return manager!=null && manager.canAuthenticate(authenticators())==android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
 }
 private boolean enabledLock(){return getSharedPreferences("guard",MODE_PRIVATE).getBoolean("enabled",false);}
 public class DeviceGuard {
  @JavascriptInterface public boolean available(){return availableLock();}
  @JavascriptInterface public boolean enabled(){return enabledLock();}
  @JavascriptInterface public void toggle(){runOnUiThread(()->{if(ready&&!locked&&!prompting)unlock(true);});}
 }
 private void unlock(boolean toggle){
  if(android.os.Build.VERSION.SDK_INT<30 || prompting || !foreground)return;
  if(!availableLock()){
   android.widget.Toast.makeText(this,"Check Android screen lock / Kagua kufuli la simu",android.widget.Toast.LENGTH_LONG).show();
   if(locked) finish();
   return;
  }
  final android.os.CancellationSignal signal=new android.os.CancellationSignal();
  authSignal=signal;
  prompting=true;
  new android.hardware.biometrics.BiometricPrompt.Builder(this)
    .setTitle("Digital Elites")
    .setSubtitle(toggle?(enabledLock()?"Disable app lock / Zima kufuli":"Enable app lock / Washa kufuli"):"Unlock / Fungua")
    .setAllowedAuthenticators(authenticators())
    .build().authenticate(signal,getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
      public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult result){
       if(signal!=authSignal || isFinishing() || isDestroyed())return;
       authSignal=null;
       prompting=false;
       if(!foreground){locked=enabledLock();return;}
       locked=false;
       if(toggle)getSharedPreferences("guard",MODE_PRIVATE).edit().putBoolean("enabled",!enabledLock()).commit();
       deliver();
       web.setVisibility(View.VISIBLE);
       if(enabledLock())getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
       else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
       web.evaluateJavascript("window.guardUpdated && window.guardUpdated()",null);
      }
      public void onAuthenticationError(int err,CharSequence message){
       if(signal!=authSignal || isFinishing() || isDestroyed())return;
       authSignal=null;
       prompting=false;
       android.widget.Toast.makeText(MainActivity.this,message,android.widget.Toast.LENGTH_SHORT).show();
       if(locked)finish();
      }
    });
 }
 protected void onStop(){
  foreground=false;
  if(pendingMedia!=null){pendingMedia.deny();pendingMedia=null;}
  web.evaluateJavascript("window.dispatchEvent(new Event('de-background'))",null);
  if(authSignal!=null){
    android.os.CancellationSignal previous=authSignal;
    authSignal=null;prompting=false;previous.cancel();
  }
  if(enabledLock()){
   locked=true;closeVideo();web.setVisibility(View.INVISIBLE);
   web.evaluateJavascript("document.querySelectorAll('video').forEach(v=>v.pause())",null);
  }
  super.onStop();
 }
 protected void onResume(){
  super.onResume();
  foreground=true;
  if(locked)unlock(false);
 }
 private PermissionRequest pendingMedia;
 private boolean trusted(PermissionRequest request){
  return foreground && ready && !locked && "https://creativepros.invalid/index.html".equals(web.getUrl())
    && "https".equals(request.getOrigin().getScheme()) && "creativepros.invalid".equals(request.getOrigin().getHost())
    && request.getOrigin().getPort()==-1;
 }
 private void mediaPermission(PermissionRequest request,boolean ask){
  if(!trusted(request)||pendingMedia!=null){request.deny();return;}
  java.util.ArrayList<String> missing=new java.util.ArrayList<>();
  for(String resource:request.getResources()){
   String permission;
   if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))permission=android.Manifest.permission.RECORD_AUDIO;
   else if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))permission=android.Manifest.permission.CAMERA;
   else {request.deny();return;}
   if(checkSelfPermission(permission)!=android.content.pm.PackageManager.PERMISSION_GRANTED)missing.add(permission);
  }
  if(missing.isEmpty())request.grant(request.getResources());
  else if(ask){pendingMedia=request;requestPermissions(missing.toArray(new String[0]),36);}
  else request.deny();
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
  super.onRequestPermissionsResult(code,permissions,results);
  if(code==36&&pendingMedia!=null){
   PermissionRequest current=pendingMedia;pendingMedia=null;mediaPermission(current,false);
  }
 }
 WebView web;
 View expanded; WebChromeClient.CustomViewCallback exitVideo;
 ValueCallback<android.net.Uri[]> chooser;
 protected void onActivityResult(int request,int result,android.content.Intent data){
  super.onActivityResult(request,result,data);
  if(request!=35 || chooser==null)return;
  android.net.Uri uri=result==RESULT_OK && data!=null?data.getData():null;
  chooser.onReceiveValue(uri!=null && "content".equals(uri.getScheme())?new android.net.Uri[]{uri}:null);
  chooser=null;
 }
 boolean ready;
 String pending;
 private void receive(android.content.Intent intent){
  android.net.Uri u=intent.getData();
  if(u==null||!"tz.digitalelites.community".equals(u.getScheme())||!"auth".equals(u.getHost())||!"/callback".equals(u.getPath()))return;
  String code=u.getQueryParameter("code");
  if(code!=null && code.matches("[a-zA-Z0-9_-]{16,256}")){pending=code;deliver();}
 }
 private void deliver(){
  if(ready && !locked && pending!=null){
   web.evaluateJavascript("window.receiveCode('"+pending+"')",null);pending=null;
  }
 }
 protected void onNewIntent(android.content.Intent i){super.onNewIntent(i);receive(i);}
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
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSafeBrowsingEnabled(true);
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  web.setWebChromeClient(new WebChromeClient(){
  @Override public void onPermissionRequest(PermissionRequest request){mediaPermission(request,true);}
  @Override public void onPermissionRequestCanceled(PermissionRequest request){if(request==pendingMedia)pendingMedia=null;}
  public void onShowCustomView(View view,CustomViewCallback callback){
   if(locked||expanded!=null){callback.onCustomViewHidden();return;}
   expanded=view;exitVideo=callback;
   root.addView(view,new android.widget.FrameLayout.LayoutParams(-1,-1));web.setVisibility(View.GONE);
  }
  public void onHideCustomView(){closeVideo();}
  public boolean onShowFileChooser(WebView v,ValueCallback<android.net.Uri[]> callback,FileChooserParams params){
   if(!"https://creativepros.invalid/index.html".equals(v.getUrl()))return false;
   if(chooser!=null)chooser.onReceiveValue(null);
   chooser=callback;
   android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
   i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
   i.setType("*/*");i.putExtra(android.content.Intent.EXTRA_MIME_TYPES,params.getAcceptTypes());
   try{startActivityForResult(i,35);}catch(android.content.ActivityNotFoundException ex){callback.onReceiveValue(null);chooser=null;}
   return true;
  }
 });
  web.setWebViewClient(new WebViewClient(){
   public void onPageFinished(WebView v,String url){
    ready="https://creativepros.invalid/index.html".equals(url);deliver();
   }
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){if(req.isForMainFrame() && "https".equals(req.getUrl().getScheme()) && (req.hasGesture() || ("zyybqocqndpqbqeqhnto.supabase.co".equals(req.getUrl().getHost()) && "/auth/v1/authorize".equals(req.getUrl().getPath())))){
     try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,req.getUrl()));}
     catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(v.getContext(),"Hakuna kivinjari",0).show();}
    }
    return true;}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    if("https".equals(req.getUrl().getScheme()) && ("digital-elites.vercel.app".equals(req.getUrl().getHost()) || "creative-pros-tz.vercel.app".equals(req.getUrl().getHost()) || req.getUrl().getHost()!=null && req.getUrl().getHost().endsWith(".supabase.co")))return null;
    String path=req.getUrl().getLastPathSegment();
    if("creativepros.invalid".equals(req.getUrl().getHost())&&path!=null&&path.matches("index[.]html|app[.]js|sdk[.]js|uploader[.]js|(logo|brand|p3184291|p3184298|p5905709|community|join|login|lessons)[.]webp|icons[.]ttf|style[.]css")){
     String type=path.endsWith("css")?"text/css":path.endsWith("html")?"text/html":path.endsWith("js")?"application/javascript":path.endsWith("ttf")?"font/ttf":"image/webp";
     try{return new WebResourceResponse(type,type.startsWith("font")||type.startsWith("image")?null:"UTF-8",getAssets().open(path));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",null);
   }
  });
  if(android.os.Build.VERSION.SDK_INT>=30){
    web.addJavascriptInterface(new DeviceGuard(),"DeviceGuard");
    if(enabledLock()){locked=true;web.setVisibility(View.INVISIBLE);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);}
  }
  setContentView(root);receive(getIntent());web.loadUrl("https://creativepros.invalid/index.html");
 }
 private void closeVideo(){
  if(expanded==null)return;
  ((ViewGroup)expanded.getParent()).removeView(expanded);expanded=null;
  web.setVisibility(locked?View.INVISIBLE:View.VISIBLE);exitVideo.onCustomViewHidden();
 }
 public void onBackPressed(){if(expanded!=null){closeVideo();return;}web.evaluateJavascript("window.goBack && window.goBack()",r->{if(!"true".equals(r))finish();});}
}
