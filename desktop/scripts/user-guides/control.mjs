/** Licensing dashboard screenshots from an isolated control database. */
import { writeFile, readFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import electron from 'electron'
import { isolatedBackend, electronRun } from './lib.mjs'
const here = dirname(fileURLToPath(import.meta.url))
export const CONTROL = { email: 'owner@example.com', password: 'Control-Pass-2026' }
const b = await isolatedBackend('manzoma-guide-control-', { APP_ENV: 'local', ERP_CONTROL_ENABLED: 'true', SESSION_DRIVER: 'file', CACHE_STORE: 'file', ERP_CONTROL_PASSWORD: CONTROL.password, SESSION_SECURE_COOKIE: 'false', ERP_WEB_ENABLED: 'true' })
Object.assign(b.env, { CONTROL_DB_CONNECTION: 'sqlite', CONTROL_DB_DATABASE: join(b.output, 'control.sqlite'), ERP_LICENSE_PRIVATE_KEY: join(b.output, 'private.pem'), ERP_LICENSE_PUBLIC_KEY: join(b.output, 'public.pem'), ERP_LICENSE_ISSUER: b.baseUrl, ERP_RELEASE_UPLOADS: join(b.output, 'uploads') })
await writeFile(join(b.output, 'control.sqlite'), '')
b.run(['artisan', 'migrate', '--force', '--no-interaction'])
b.run(['artisan', 'erp:control-install', '--email=' + CONTROL.email, '--name=مسؤول التراخيص', '--no-interaction'])
b.boot(`
use App\\Control\\Services\\{LicenseService,LicenseSigner}; use App\\Control\\Models\\{LicensedDevice,CompanyMigration,DesktopRelease};
$s = app(LicenseService::class);
$mk = fn($n,$e,$m,$st,$c,$d,$x) => $s->save(['customer_name'=>$n,'email'=>$e,'mode'=>$m,'status'=>$st,'max_companies'=>$c,'max_devices'=>$d,'expires_at'=>$x,'notes'=>'']);
$a = $mk('النيل لفلاتر المياه','nile@example.com','hybrid','active',1,5,now()->addYear()->toIso8601String());
$bb = $mk('الدلتا للصيانة','delta@example.com','online','active',2,3,now()->addDays(20)->toIso8601String());
$c = $mk('شركة الأمل','amal@example.com','offline','suspended',1,2,now()->addMonths(4)->toIso8601String());
$dev = function($l,$name) use ($s) { $k = openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]); $p = openssl_pkey_get_details($k)['key']; $id = hash('sha256',$p); $m = hash('sha256','m'.$id); openssl_sign(implode("\\n",['manzoma-device-v1',$id,$m]),$proof,$k,OPENSSL_ALGO_SHA256); $s->activate($l->id.'.'.$l->activation_secret,['device_id'=>$id,'public_key'=>$p,'machine_hash'=>$m,'name'=>$name,'platform'=>'win32','existing_companies'=>[],'proof'=>LicenseSigner::encode($proof)], '127.0.0.1'); return LicensedDevice::findOrFail($id); };
$d1 = $dev($a,'الكمبيوتر الرئيسي'); $cid=(string) Illuminate\\Support\\Str::uuid(); $s->reserveOffline($d1,$cid); $s->confirmOffline($d1->fresh(),[['id'=>$cid,'name'=>'النيل لفلاتر المياه']]);
$d2 = $dev($bb,'جهاز الاستقبال'); $d3 = $dev($bb,'جهاز المحاسبة');
CompanyMigration::forceCreate(['id'=>(string) Illuminate\\Support\\Str::uuid()] + (function() use ($a,$d1,$cid){ $cols = Illuminate\\Support\\Facades\\Schema::connection('control')->getColumnListing('company_migrations'); $v = ['license_id'=>$a->id,'device_id'=>$d1->id,'licensed_company_id'=>Illuminate\\Support\\Facades\\DB::connection('control')->table('licensed_companies')->value('id'),'source_company_key'=>$cid,'company_name'=>'النيل لفلاتر المياه','destination_slug'=>'company_'.str_repeat('a1',16),'state'=>'failed','failed_phase'=>'import','failure_code'=>'invalid_archive','failure_message'=>'تعذر قراءة ملف النسخة المرفوعة.','upload_bytes'=>14680064,'received_bytes'=>14680064,'chunk_bytes'=>4194304,'chunk_count'=>4,'created_at'=>now(),'updated_at'=>now()]; return array_intersect_key($v, array_flip($cols)); })());
foreach ([['windows','XO-Arcade-Setup-1.1.0.exe',220],['mac_arm64','XO-Arcade-1.1.0-arm64.dmg',190],['mac_x64','XO-Arcade-1.1.0-x64.dmg',195]] as [$p,$f,$mb]) { DesktopRelease::forceCreate(array_intersect_key(['platform'=>$p,'version'=>'1.1.0','original_name'=>$f,'filename'=>$f,'file_name'=>$f,'path'=>'downloads/'.$f,'size'=>$mb*1048576,'received_bytes'=>$mb*1048576,'sha256'=>hash('sha256',$f),'status'=>'published','published_at'=>now(),'downloads'=>12,'notes'=>'الإصدار الأول','created_at'=>now(),'updated_at'=>now()], array_flip(Illuminate\\Support\\Facades\\Schema::connection('control')->getColumnListing('desktop_releases')))); }
`)
const server = await b.start()
try {
  await writeFile(join(b.output, 'control-plan.json'), JSON.stringify({ baseUrl: b.baseUrl, ...CONTROL }))
  await electronRun(electron, [join(here, 'control-capture.cjs'), join(b.output, 'control-plan.json'), b.output], b.env)
  const r = JSON.parse(await readFile(join(b.output, 'result.json'), 'utf8'))
  console.log('control shots', Object.keys(r.shots).length); r.problems.forEach((p) => console.log(' -', p))
} finally { server.kill(); await writeFile(join(b.output, 'server.log'), b.log()); console.log('OUTPUT ' + b.output) }
