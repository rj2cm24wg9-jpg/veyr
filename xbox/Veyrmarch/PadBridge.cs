using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Windows.Gaming.Input;

namespace Veyrmarch
{
    /// <summary>Reads the controllers each frame and sends what changed. Bridge/bridge.js makes a web gamepad of it.</summary>
    internal sealed class PadBridge
    {
        private const int Most = 8;
        private readonly Action<string> send;
        /// <summary>A controller keeps its number for as long as it is connected.</summary>
        private readonly Gamepad[] pads = new Gamepad[Most];
        private readonly string[] last = new string[Most];
        private readonly DateTimeOffset[] still = new DateTimeOffset[Most];
        private bool aDown = true;

        /// <summary>A was pressed, for the shell's own screens.</summary>
        public event Action Accept;

        public PadBridge(Action<string> send) { this.send = send; }

        public void Poll()
        {
            IReadOnlyList<Gamepad> now = Gamepad.Gamepads;
            for (var i = 0; i < Most; i++)
                if (pads[i] != null && !now.Contains(pads[i]))
                {
                    pads[i] = null;
                    last[i] = null;
                    send($"{{\"t\":\"pad\",\"v\":1,\"i\":{i},\"on\":false}}");
                }
            foreach (var pad in now)
            {
                if (Array.IndexOf(pads, pad) >= 0) continue;
                var free = Array.IndexOf(pads, null);
                if (free >= 0) pads[free] = pad;
            }
            var a = false;
            for (var i = 0; i < Most; i++)
            {
                if (pads[i] == null) continue;
                var r = pads[i].GetCurrentReading();
                a |= (r.Buttons & GamepadButtons.A) != 0;
                var say = $"{{\"t\":\"pad\",\"v\":1,\"i\":{i},\"on\":true,\"b\":{(uint)r.Buttons & 0xffff},\"l\":{N(r.LeftTrigger)},\"r\":{N(r.RightTrigger)},\"lx\":{N(r.LeftThumbstickX)},\"ly\":{N(r.LeftThumbstickY)},\"rx\":{N(r.RightThumbstickX)},\"ry\":{N(r.RightThumbstickY)}}}";
                if (say != last[i]) { last[i] = say; send(say); }
                if (still[i] != default(DateTimeOffset) && DateTimeOffset.Now >= still[i]) { still[i] = default(DateTimeOffset); pads[i].Vibration = default(GamepadVibration); }
            }
            if (a && !aDown) Accept?.Invoke();
            aDown = a;
        }

        /// <summary>Says everything again: the page is new, or was away.</summary>
        public void Announce() => Array.Clear(last, 0, last.Length);

        /// <summary>The console's own menu is over the game: let go of everything and stop shaking.</summary>
        public void Rest()
        {
            foreach (var pad in pads) if (pad != null) pad.Vibration = default(GamepadVibration);
            Array.Clear(still, 0, still.Length);
            send("{\"t\":\"rest\"}");
            Announce();
        }

        public void Rumble(int i, double strong, double weak, double ms)
        {
            if (i < 0 || i >= Most || pads[i] == null) return;
            pads[i].Vibration = new GamepadVibration { LeftMotor = Unit(strong), RightMotor = Unit(weak) };
            still[i] = DateTimeOffset.Now.AddMilliseconds(Math.Min(2000, Math.Max(0, ms)));
        }

        private static double Unit(double n) => n > 0 ? Math.Min(1, n) : 0;
        /// <summary>Three places are finer than a thumb, and stop a resting stick's noise from being news every frame.</summary>
        private static string N(double n) => n.ToString("0.###", CultureInfo.InvariantCulture);
    }
}
