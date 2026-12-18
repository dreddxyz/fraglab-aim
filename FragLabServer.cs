using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

// Сборка для встроенного в Windows 10/11 .NET Framework 4.x:
// csc /codepage:65001 /r:System.Web.Extensions.dll /out:FragLabServer.exe FragLabServer.cs
class FragLabServer
{
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string[] Sessions = { "Понедельник · 18:00 · Разогрев", "Среда · 18:00 · Повторение", "Пятница · 18:00 · Разминка" };
    static int sequence;
    static void Send(Stream stream, int status, string type, byte[] body)
    {
        string header = "HTTP/1.1 " + status + " " + ((HttpStatusCode)status).ToString()
            + "\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\nContent-Type: "
            + type + "\r\nContent-Length: " + body.Length + "\r\n\r\n";
        byte[] bytes = Encoding.ASCII.GetBytes(header);
        stream.Write(bytes, 0, bytes.Length);
        stream.Write(body, 0, body.Length);
    }
    static void Json(Stream stream, int status, object payload)
    {
        Send(stream, status, "application/json; charset=utf-8",
            Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(payload)));
    }
    static void SaveBooking(Stream stream, byte[] body)
    {
        string name, email, session;
        try {
            var fields = new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(Encoding.UTF8.GetString(body));
            name = fields["name"].Trim(); email = fields["email"].Trim(); session = fields["session"];
            if (name.Length < 1 || name.Length > 80 || email.Length > 160 ||
                !Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$") || !Sessions.Contains(session)) throw new FormatException();
        } catch { Json(stream, 400, new { error = "Проверьте имя, почту и занятие" }); return; }
        string id = Guid.NewGuid().ToString("N");
        int number = Interlocked.Increment(ref sequence);
        string folder = Path.Combine(Root, "registrations");
        Directory.CreateDirectory(folder);
        var record = new { id = number, name, email, session };
        File.WriteAllText(Path.Combine(folder, id + ".json"), new JavaScriptSerializer().Serialize(record), Encoding.UTF8);
        Json(stream, 201, record);
    }
    static void Handle(TcpClient client)
    {
        using (client) {
            client.ReceiveTimeout = 5000;
            client.SendTimeout = 5000;
            var stream = client.GetStream();
            try {
                var header = new StringBuilder();
                while (header.Length < 16384) {
                    int c = stream.ReadByte();
                    if (c < 0) return;
                    header.Append((char)c);
                    if (c == 10 && header.Length >= 4 && header.ToString(header.Length-4,4) == "\r\n\r\n") break;
                }
                string[] lines = header.ToString().Split(new[] {"\r\n"}, StringSplitOptions.None);
                string[] request = lines[0].Split(' ');
                if (header.Length >= 16384 || request.Length != 3) { Json(stream,400,new { error = "Некорректный запрос" }); return; }
                string path = request[1].Split('?')[0];
                if (request[0] == "POST" && path == "/api/bookings") {
                    string length = lines.FirstOrDefault(x => x.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase));
                    int size;
                    if (length == null || !int.TryParse(length.Substring(15).Trim(),out size) || size < 1 || size > 4096) {
                        Json(stream,400,new { error = "Недопустимый размер запроса" }); return;
                    }
                    byte[] body = new byte[size];
                    for (int offset=0; offset<size;) {
                        int count = stream.Read(body,offset,size-offset);
                        if (count == 0) return;
                        offset += count;
                    }
                    SaveBooking(stream,body); return;
                }
                if (request[0] == "GET") {
                    if (path == "/api/sessions") { Json(stream,200,Sessions); return; }
                    if (path == "/") path = "/index.html";
                    if (Regex.IsMatch(path, @"^/(index\.html|club\.js|aim\.js|aim\.css|script\.js|style\.css)$")) {
                        string file = Path.Combine(Root,path.Substring(1));
                        if (File.Exists(file)) {
                            var types = new Dictionary<string,string> { {".html","text/html; charset=utf-8"},
                                {".js","text/javascript; charset=utf-8"},{".css","text/css; charset=utf-8"},
                                {".json","application/json; charset=utf-8"},{".jpg","image/jpeg"} };
                            Send(stream,200,types[Path.GetExtension(file)],File.ReadAllBytes(file)); return;
                        }
                    }
                }
                Json(stream,404,new { error = "Адрес не найден" });
            } catch (IOException) { }
            catch (Exception ex) { Console.Error.WriteLine(ex.Message); try { Json(stream,500,new { error = "Ошибка локального сервера" }); } catch (IOException) { } }
        }
    }
    static int Main(string[] args)
    {
        try {
            string folder = Path.Combine(Root, "registrations");
            sequence = Directory.Exists(folder) ? Directory.GetFiles(folder, "*.json").Length : 0;
            int port = args.Length == 0 ? 18085 : int.Parse(args[0]);
            var server = new TcpListener(IPAddress.Loopback,port);
            try { server.Start(); }
            catch (SocketException ex) {
                if (args.Length != 0 || ex.SocketErrorCode != SocketError.AddressAlreadyInUse) throw;
                server = new TcpListener(IPAddress.Loopback, 0);
                server.Start();
                port = ((IPEndPoint)server.LocalEndpoint).Port;
            }
            string url = "http://127.0.0.1:" + port + "/";
            Console.WriteLine("FRAGLAB открыт по адресу " + url + "\nДля остановки закройте это окно.");
            if (args.Length == 0) Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            while (true) {
                TcpClient client = server.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(_ => Handle(client));
            }
        } catch (Exception ex) { Console.Error.WriteLine(ex.Message); return 1; }
    }
}
