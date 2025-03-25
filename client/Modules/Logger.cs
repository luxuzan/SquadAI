using BepInEx.Logging;
using System;
using System.Diagnostics;
using UnityEngine;

namespace friendlyPMC.Modules
{
    internal class Logger
    {
        public Logger()
        {
        }

        public static void LogInfo(string message)
        {
#if DEBUG
            friendlyPMC.Log.LogInfo($"[{Time.time}] " + message);
#endif
        }

        public static void LogTrace(string message)
        {
#if DEBUG
            var stackTrace = new StackTrace();
            friendlyPMC.Log.LogDebug($"[{Time.time}] {message}\nStackTrace:\n{stackTrace}");
#endif
        }

        public static void LogError(string message)
        {
            friendlyPMC.Log.LogError(message);
        }
        public static void LogError(Exception error)
        {
            friendlyPMC.Log.LogError(error);
        }
    }
}
