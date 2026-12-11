using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Common;

[ApiController]
[Produces("application/json")]
public abstract class ApiControllerBase : ControllerBase
{
}
