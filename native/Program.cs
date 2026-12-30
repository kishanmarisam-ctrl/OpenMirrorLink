using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Security.Cryptography;
using Windows.Storage.Streams;

static class Program
{
    static Guid UUID(int value) => Guid.Parse($"{value:x8}-0000-1000-8000-00805f9b34fb");
    static IBuffer Bytes(params byte[] values) => CryptographicBuffer.CreateFromByteArray(values);
    static GattServiceProvider provider;
    static async Task<GattLocalCharacteristic> Create(int id, GattCharacteristicProperties flags, IBuffer value=null) {
        var p=new GattLocalCharacteristicParameters {
            CharacteristicProperties=flags,ReadProtectionLevel=GattProtectionLevel.EncryptionRequired,
            WriteProtectionLevel=GattProtectionLevel.EncryptionRequired
        };
        if(value != null)p.StaticValue=value;
        var result=await provider.Service.CreateCharacteristicAsync(UUID(id),p);
        return result.Characteristic ?? throw new InvalidOperationException();
    }
    static async Task<GattLocalCharacteristic> Report(byte id,int length) {
        var c=await Create(0x2a4d,GattCharacteristicProperties.Read|GattCharacteristicProperties.Notify,Bytes(new byte[length]));
        var d=await c.CreateDescriptorAsync(UUID(0x2908),new GattLocalDescriptorParameters {
            StaticValue=Bytes(id,1),ReadProtectionLevel=GattProtectionLevel.EncryptionRequired
        });
        if(d.Descriptor==null)throw new InvalidOperationException();
        return c;
    }
    static async Task<int> Main(string[] args){
        if (args.Length > 0) return args.Length == 1 ? await WirelessDisplay.Run(args[0]) : 1;
        try {
            var adapter=await BluetoothAdapter.GetDefaultAsync();
            if(adapter?.IsPeripheralRoleSupported!=true)return 2;
            var result=await GattServiceProvider.CreateAsync(UUID(0x1812));
            if(result.Error!=BluetoothError.Success)return 3;
            provider=result.ServiceProvider;
            var read=GattCharacteristicProperties.Read;
            await Create(0x2a4a,read,Bytes(0x11,1,0,2));
            await Create(0x2a4b,read,Bytes(Convert.FromHexString("05010902A10185010901A1000509190129031500250195037501810295017505810105010930093109381581257F750895038106C0C005010906A1018502050719E029E71500250175019508810295017508810195067508150025650507190029658100C0")));
            var ctl=await Create(0x2a4c,GattCharacteristicProperties.WriteWithoutResponse);
            ctl.WriteRequested+=async (_,e)=>{var def=e.GetDeferral();try{await e.GetRequestAsync();}finally{def.Complete();}};
            var mouse=await Report(1,4);
            var keyboard=await Report(2,8);
            provider.StartAdvertising(new GattServiceProviderAdvertisingParameters{IsConnectable=true,IsDiscoverable=true});
            string line;
            while((line=await Console.In.ReadLineAsync())!=null){
                if(provider.AdvertisementStatus==GattServiceProviderAdvertisementStatus.Aborted)return 4;
                var m=mouse.SubscribedClients;var k=keyboard.SubscribedClients;
                bool ready=m.Count==1&&k.Count==1&&m[0].Session.DeviceId.Id==k[0].Session.DeviceId.Id;
                if(line=="ML?"||line=="PING"){Console.WriteLine(ready?"MLHID1 READY":"MLHID1 WAIT");continue;}
                if(!ready)continue;
                var parts=line.Split(' ');
                if(parts.Length==5&&parts[0]=="M"&&sbyte.TryParse(parts[1],out var x)&&sbyte.TryParse(parts[2],out var y)&&sbyte.TryParse(parts[3],out var w)&&byte.TryParse(parts[4],out var b)&&b<=1){
                    await mouse.NotifyValueAsync(Bytes(b,(byte)x,(byte)y,(byte)w),m[0]);
                } else if(parts.Length==3&&parts[0]=="K"&&byte.TryParse(parts[1],out var key)&&key<=101&&byte.TryParse(parts[2],out var mods)&&mods<=2){
                    await keyboard.NotifyValueAsync(Bytes(mods,0,key,0,0,0,0,0),k[0]);
                    await keyboard.NotifyValueAsync(Bytes(new byte[8]),k[0]);
                }
            }
            return 0;
        }catch{return 1;}finally{provider?.StopAdvertising();}
    }
}
