using HarmonyLib;
using System;
using System.Collections.Generic;
using friendlyPMC.Modules;
using UnityEngine;
using System.Diagnostics;

namespace friendlyPMC.Components
{
    internal class FollowerAIAgent<T> : AICoreAgentClass<T>
    {
        public FollowerAIAgent(AICoreControllerClass aiCoreController, AICoreStrategyAbstractClass<T> strategy, Dictionary<T, GClass168> nodesDictionary, GameObject monoBehObject, string name, Func<T, GClass168> lazyGetter) : base(aiCoreController, strategy, nodesDictionary, monoBehObject, name, lazyGetter)
        {

        }

        public event Action<AICoreActionResultStruct<T, GClass26>> OnUpdate;
        public event EventHandler<EventArgs> OnDispose;
        public override void Update()
        {
            try
            {
                base.Update();
                AICoreActionResultStruct<T, GClass26>? actionResultStruct = base.LastResult();

                if (actionResultStruct.HasValue) OnUpdate?.Invoke(actionResultStruct.Value);

            }
            catch (Exception ex)
            {
                Modules.Logger.LogError("AIAgent Error");
                Modules.Logger.LogError(ex);
            }
        }
        public new void Dispose()
        {
            base.Dispose();
            OnDispose?.Invoke(this, EventArgs.Empty);
        }
    }
}
