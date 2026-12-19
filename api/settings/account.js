const { getSql, ensureSharedSettings, getSettings } = require('../../server/sharedSettings');
module.exports = async function handler(req,res){
  res.setHeader('Cache-Control','no-store, max-age=0');
  if(!['PUT','POST'].includes(req.method)) return res.status(405).json({ok:false,message:'Method Not Allowed'});
  try{
    const sql=await getSql(); await ensureSharedSettings(sql); const current=await getSettings(sql); const b=req.body&&typeof req.body==='object'?req.body:{};
    const currentUsername=String(b.currentUsername||'').trim(); const currentPassword=String(b.currentPassword||''); const username=String(b.username||'').trim(); const newPassword=String(b.newPassword||'');
    if(!current) return res.status(503).json({ok:false,message:'إعدادات تسجيل الدخول غير مهيأة.'});
    const currentOk=currentPassword===String(current.password) && currentUsername===String(current.username);
    if(!currentOk) return res.status(401).json({ok:false,message:'اسم المستخدم أو كلمة السر الحالية غير صحيحة.'});
    if(!username) return res.status(400).json({ok:false,message:'اسم المستخدم الجديد مطلوب.'});
    if(newPassword.length<4) return res.status(400).json({ok:false,message:'كلمة السر الجديدة يجب أن تكون 4 أحرف أو أرقام على الأقل.'});
    const updated=(await sql`UPDATE shared_settings SET username=${username}, password=${newPassword}, credential_state='custom', updated_at=now() WHERE id=1 RETURNING username,shop_name,language,theme,credential_state,updated_at`)[0];
    if(!updated) return res.status(500).json({ok:false,message:'تعذر تحديث بيانات الدخول.'});
    return res.json({ok:true,username:updated.username,shopName:updated.shop_name,language:updated.language,theme:updated.theme,credentialState:updated.credential_state,updatedAt:updated.updated_at});
  }catch(e){ console.error('settings/account:',e); return res.status(500).json({ok:false,message:`فشل حفظ بيانات الدخول: ${e?.message||'خطأ غير معروف'}`,code:'ACCOUNT_SAVE_FAILED'}); }
};
